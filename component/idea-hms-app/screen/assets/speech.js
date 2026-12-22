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
  // An offline context decodes straight to 16 kHz without opening the speakers, which can take seconds.
  const clip = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await blob.arrayBuffer());
  const wav = encodeWav(clip.getChannelData(0).subarray(0, 60 * 16000));
  let binary = "";
  for (let i = 0; i < wav.length; i += 32768) binary += String.fromCharCode(...wav.subarray(i, i + 32768));
  return btoa(binary);
}

export function initSpeech({ api, enabled }) {
  let active = null; // One recording or transcription at a time.

  function release(job) {
    clearTimeout(job.timer);
    clearInterval(job.meter);
    job.stream?.getTracks().forEach((track) => track.stop());
    if (job.context?.state !== "closed") job.context?.close();
    if (active === job) active = null;
  }
  function show(row, label, status = "", recording = false) {
    const button = row.querySelector("button");
    button.querySelector("span").textContent = label;
    button.setAttribute("aria-pressed", String(recording));
    row.querySelector("[role=status]").textContent = status;
  }
  async function start(row, note) {
    const status = row.querySelector("[role=status]");
    if (active) { status.textContent = "Finish the other recording first."; return; }
    const job = (active = { row, note, queue: Promise.resolve(), pending: 0, peak: 0, language: row.querySelector("select").value });
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Speech needs a secure (https) address.");
      job.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!note.isConnected) { release(job); return; }
      job.context = new AudioContext();
      job.analyser = job.context.createAnalyser();
      job.context.createMediaStreamSource(job.stream).connect(job.analyser);
      record(job);
      job.meter = setInterval(() => listen(job), 50);
      job.timer = setTimeout(() => stop(job), MAX_MS);
      show(row, "Stop", "Listening… text appears when you pause. Up to 1 minute.", true);
    } catch (error) {
      release(job);
      show(row, "Speak", error.name === "NotAllowedError" ? "Allow the microphone in your browser to use Speak." : error.name === "NotFoundError" ? "No microphone was found." : error.message);
    }
  }
  // Each part is a complete recording, so it can be transcribed while the next one is spoken.
  // The next part starts before the last one stops, so no word is clipped between them.
  function record(job, previous) {
    const chunks = [];
    const part = { loud: 0, quiet: 0, began: Date.now() };
    const recorder = new MediaRecorder(job.stream);
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.onstart = () => previous?.state === "recording" && previous.stop();
    recorder.onstop = () => {
      if (!job.sent || part.loud > job.peak / 4) send(job, new Blob(chunks, { type: recorder.mimeType }));
      if (job.recorder === recorder) finish(job);
    };
    recorder.start();
    Object.assign(job, { recorder, previous, part });
  }
  // Cut only in a pause, and only when the last part is done, so a slow server gets fewer, longer parts.
  function listen(job) {
    const { part, recorder } = job;
    const wave = new Float32Array(job.analyser.fftSize);
    job.analyser.getFloatTimeDomainData(wave);
    const level = Math.sqrt(wave.reduce((sum, value) => sum + value * value, 0) / wave.length);
    job.peak = Math.max(level, job.peak * 0.999);
    part.loud = Math.max(level, part.loud);
    part.quiet = level < job.peak / 12 ? part.quiet + 1 : 0;
    // Cut 0.2 seconds into a pause: waiting longer would split the next word.
    if (part.quiet >= 4 && !job.pending && part.loud > job.peak / 4 && Date.now() - part.began > 3000 && recorder.state === "recording") record(job, recorder);
  }
  function stop(job) {
    for (const recorder of [job.previous, job.recorder]) if (recorder?.state === "recording") recorder.stop();
  }
  function send(job, blob) {
    job.sent = true;
    job.pending += 1;
    job.queue = job.queue.then(async () => {
      if (job.error || !job.note.isConnected) return;
      const { text, language } = await api("speech", { payload: { audioBase64: await toWavBase64(blob), language: job.language } });
      // Auto finds the language once; repeating it would double the wait.
      job.language ||= text ? language || "" : "";
      if (!text) return;
      const next = [job.note.value.trimEnd(), text].filter(Boolean).join(" ");
      if (job.note.maxLength > 0 && next.length > job.note.maxLength) throw new Error("The note is full. Shorten it and try again.");
      job.note.value = next;
      job.note.dispatchEvent(new Event("input", { bubbles: true }));
      job.added = true;
    }).catch((error) => {
      job.error ||= error;
      stop(job);
    }).finally(() => { job.pending -= 1; });
  }
  async function finish(job) {
    const { row } = job;
    clearInterval(job.meter);
    clearTimeout(job.timer);
    job.stream.getTracks().forEach((track) => track.stop());
    const button = row.querySelector("button");
    button.disabled = true;
    show(row, "Speak", "Turning speech into text…");
    await job.queue;
    release(job);
    button.disabled = false;
    show(row, "Speak", job.error ? `${job.error.message}${job.added ? " Earlier words were added." : ""}` : job.added ? "Added. Check names and numbers before saving." : "No speech was heard. Try again.");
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
      row.innerHTML = '<button type="button" class="btn small" aria-pressed="false"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg><span>Speak</span></button><select><option value="">Auto</option><option value="en">English</option><option value="ta">தமிழ்</option></select><span class="muted small" role="status"></span>';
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
