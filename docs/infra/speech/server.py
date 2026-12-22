"""Private speech-to-text for care notes. Audio stays in memory and is never logged or stored."""
import io
import json
import os
import sys
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MAX_SECONDS = 61
MAX_BYTES = MAX_SECONDS * 32000 + 4096
LANGUAGES = {"en", "ta"}


class BadAudio(ValueError):
    pass


def read_wav(data):
    """Return 16 kHz mono samples, or raise BadAudio."""
    import numpy as np

    try:
        with wave.open(io.BytesIO(data)) as clip:
            if (clip.getnchannels(), clip.getsampwidth(), clip.getframerate()) != (1, 2, 16000):
                raise BadAudio("Use 16 kHz mono 16-bit WAV audio.")
            frames = clip.readframes(MAX_SECONDS * 16000 + 1)
    except (wave.Error, EOFError) as error:
        raise BadAudio("The recording could not be read.") from error
    samples = np.frombuffer(frames, np.int16).astype(np.float32) / 32768
    if not 4000 <= len(samples) <= MAX_SECONDS * 16000:
        raise BadAudio("Record between a quarter second and one minute.")
    return samples


def load_model():
    from faster_whisper import WhisperModel

    return WhisperModel(
        os.getenv("SPEECH_MODEL", "Systran/faster-whisper-small"),
        revision=os.getenv("SPEECH_MODEL_REVISION") or None,
        device="cpu",
        compute_type="int8",
        # More threads are slower when other programs are busy. Raise this on a dedicated server.
        cpu_threads=int(os.getenv("SPEECH_THREADS", "2")),
    )


class Handler(BaseHTTPRequestHandler):
    model = None
    # One clip at a time keeps memory bounded. Raise this only with a bigger server.
    busy = threading.Lock()

    def reply(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.reply(200 if self.path == "/health" else 404, {"ok": self.path == "/health"})

    def do_POST(self):
        path, _, query = self.path.partition("?language=")
        length = int(self.headers.get("Content-Length") or 0)
        if path != "/transcribe" or not 0 < length <= MAX_BYTES:
            return self.reply(400, {"error": "The recording is empty or too long."})
        try:
            samples = read_wav(self.rfile.read(length))
        except BadAudio as error:
            return self.reply(400, {"error": str(error)})
        if not self.busy.acquire(timeout=60):
            return self.reply(503, {"error": "Speech to text is busy."})
        try:
            language = query
            if language not in LANGUAGES:
                # Only consider supported languages; short clips are easily mistaken for others.
                scores = dict(self.model.detect_language(samples)[2])
                language = max(LANGUAGES, key=lambda code: scores.get(code, 0))
            # The silence filter stops Whisper inventing words for an empty recording.
            segments, _ = self.model.transcribe(
                samples,
                language=language,
                beam_size=1,
                temperature=0,  # One pass only; retries could take minutes.
                vad_filter=True,
                condition_on_previous_text=False,
            )
            text = " ".join(part.text.strip() for part in segments).strip()
        finally:
            self.busy.release()
        self.reply(200, {"text": text, "language": language})

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    if "--download" in sys.argv:
        from faster_whisper import download_model

        download_model(os.environ["SPEECH_MODEL"], revision=os.environ["SPEECH_MODEL_REVISION"])
        print("Speech model saved.")
        sys.exit()
    Handler.model = load_model()
    print("Speech to text ready.", flush=True)
    ThreadingHTTPServer(("0.0.0.0", 9000), Handler).serve_forever()
