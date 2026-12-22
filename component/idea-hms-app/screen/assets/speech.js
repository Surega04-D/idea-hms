// Speech to text for care notes only. Medicines, quantities, allergies and vitals stay typed.
const NOTE_FIELDS = '[name="careWorkDone"],[name="clinicalWork"],[name="clinicalNext"],[name="complaints"],[name="history"],[name="plan"]';
const MAX_MS = 60000;

export function encodeWav(samples, rate = 16000) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, "data"); view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return new Uint8Array(view.buffer);
}

async function toWavBase64(blob) {
  const context = new AudioContext();
  try {
    const clip = await context.decodeAudioData(await blob.arrayBuffer());
    const length = Math.min(Math.ceil(clip.duration * 16000), 60 * 16000);
    const offline = new OfflineAudioContext(1, length, 16000);
    const source = offline.createBufferSource();
    source.buffer = clip; source.connect(offline.destination); source.start();
    const wav = encodeWav((await offline.startRendering()).getChannelData(0));
    let binary = "";
    for (let i = 0; i < wav.length; i += 32768) binary += String.fromCharCode(...wav.subarray(i, i + 32768));
    return btoa(binary);
  } finally {
    context.close();
  }
}

export function initSpeech({ api, enabled }) {
  let active = null; // One recording or transcription at a time.

  function release(job) {
    clearTimeout(job.timer);
    job.stream?.getTracks().forEach((track) => track.stop());
    if (active === job) active = null;
  }
  function show(row, label, status = "", recording = false) {
    const button = row.querySelector("button");
    button.textContent = label;
    button.setAttribute("aria-pressed", String(recording));
    row.querySelector("[role=status]").textContent = status;
  }
  async function start(row, note) {
    const status = row.querySelector("[role=status]");
    if (active) { status.textContent = "Finish the other recording first."; return; }
    const job = (active = { row, note, chunks: [] });
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Speech needs a secure (https) address.");
      job.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!note.isConnected) { release(job); return; }
      job.recorder = new MediaRecorder(job.stream);
      job.recorder.ondataavailable = (event) => job.chunks.push(event.data);
      job.recorder.onstop = () => finish(job);
      job.recorder.start();
      job.timer = setTimeout(() => stop(job), MAX_MS);
      show(row, "Stop", "Listening… up to 1 minute.", true);
    } catch (error) {
      release(job);
      show(row, "Speak", error.name === "NotAllowedError" ? "Allow the microphone in your browser to use Speak." : error.name === "NotFoundError" ? "No microphone was found." : error.message);
    }
  }
  function stop(job) {
    if (job.recorder?.state === "recording") job.recorder.stop();
  }
  async function finish(job) {
    const { row, note } = job;
    clearTimeout(job.timer);
    job.stream.getTracks().forEach((track) => track.stop());
    const button = row.querySelector("button");
    let message;
    try {
      if (!note.isConnected) return;
      button.disabled = true;
      show(row, "Speak", "Turning speech into text…");
      const audioBase64 = await toWavBase64(new Blob(job.chunks, { type: job.recorder.mimeType }));
      const { text } = await api("speech", { payload: { audioBase64, language: row.querySelector("select").value } });
      if (!text) message = "No speech was heard. Try again.";
      else {
        const next = [note.value.trimEnd(), text].filter(Boolean).join(" ");
        if (note.maxLength > 0 && next.length > note.maxLength) message = "The note is full. Shorten it and try again.";
        else {
          note.value = next;
          note.dispatchEvent(new Event("input", { bubbles: true }));
          message = "Added. Check names and numbers before saving.";
        }
      }
    } catch (error) {
      message = error.message;
    } finally {
      release(job);
      button.disabled = false;
      show(row, "Speak", message);
    }
  }
  function enhance() {
    if (active && !active.note.isConnected) stop(active);
    if (!enabled()) return;
    document.querySelectorAll(NOTE_FIELDS).forEach((note) => {
      if (note.tagName !== "TEXTAREA" || note.dataset.speech) return;
      note.dataset.speech = "on";
      const name = note.getAttribute("aria-label") || note.closest("label")?.firstChild?.textContent || "note";
      const row = document.createElement("div");
      row.className = "speech-row full";
      row.innerHTML = '<button type="button" class="btn small" aria-pressed="false">Speak</button><select><option value="">Auto</option><option value="en">English</option><option value="ta">தமிழ்</option></select><span class="muted small" role="status"></span>';
      // A title describes which note this is without repeating the note's own label.
      row.querySelector("button").title = name.trim();
      const language = row.querySelector("select");
      language.setAttribute("aria-label", "Spoken language");
      language.title = name.trim();
      language.value = localStorage.getItem("idea-speech-language") || "";
      language.addEventListener("change", () => localStorage.setItem("idea-speech-language", language.value));
      row.querySelector("button").addEventListener("click", () => active?.row === row ? stop(active) : start(row, note));
      note.closest("label").after(row);
    });
  }
  // Do not save a form while its dictated words are still arriving.
  document.addEventListener("submit", (event) => {
    if (!active || !event.target.contains(active.note)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    active.row.querySelector("[role=status]").textContent = "Stop speaking and wait for the text before saving.";
    active.row.scrollIntoView({ block: "center" });
  }, true);
  new MutationObserver(enhance).observe(document.body, { childList: true, subtree: true });
}
