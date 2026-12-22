# Speech to text for care notes

Clinicians choose **Speak**, talk for up to one minute, then choose **Stop**. The words are added to the care note for them to correct before saving. It is available for care notes, next step, complaints, history and plan. Medicines, quantities, allergies and vitals are always typed.

The idea comes from CARE Scribe. This version uses the open-source Whisper model on the clinic's own server, with no paid service or API key. It does not fill in forms: small free language models invented medicines during testing.

## Turn it on

1. `docker compose --profile speech-setup run --rm --build speech-setup` downloads the model once (about 1.6 GB).
2. Add `IDEA_SPEECH_URL=http://speech:9000` to `.env`.
3. `docker compose --profile speech up -d --build`, then `docker compose restart proxy`.

Remove the `.env` line and run `docker compose up -d` to hide the button again.

## Requirements

- About 1.1 GB of free memory for the speech container (limited to 2 GB). Without enough memory it still works, but can take minutes.
- Outside `localhost`, browsers only allow the microphone on an **https** address.

## Privacy and safety

- Only signed-in staff with Clinical Manage access can use it. CSRF, size and rate limits apply.
- The speech container has no internet route. Audio is held in memory only; neither audio nor text is logged or stored until the clinician saves the note.
- Whisper makes mistakes with medicine names, numbers and Tamil. Clinicians must check the text.
- Recordings are processed one at a time.
