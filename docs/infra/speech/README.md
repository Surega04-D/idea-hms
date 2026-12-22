# Speech to text for care notes

Clinicians choose **Speak**, talk for up to one minute, then choose **Stop**. Words are added to the care note at each pause, and the clinician corrects them before saving. It is available for care notes, next step, complaints, history and plan. Medicines, quantities, allergies and vitals are always typed.

The idea comes from CARE Scribe. This version uses the open-source Whisper model on the clinic's own server, with no paid service or API key. It does not fill in forms: small free language models invented medicines during testing.

## Turn it on

1. `docker compose --profile speech-setup run --rm --build speech-setup` downloads the model once (about 0.5 GB).
2. Add `IDEA_SPEECH_URL=http://speech:9000` to `.env`.
3. `docker compose --profile speech up -d --build`, then `docker compose restart proxy`.

Remove the `.env` line and run `docker compose up -d` to hide the button again.

## Requirements

- About 1 GB of free memory for the speech container (limited to 2 GB). Without enough memory it still works, but slowly.
- Outside `localhost`, browsers only allow the microphone on an **https** address.

## Speed or accuracy

The default small model took 2 to 5 seconds per test clip on an M2 Mac. The large model took 8 to 15 seconds but spelled medicine names better. To use the large one on a stronger server, add both lines to `.env`, then repeat steps 1 and 3:

```text
SPEECH_MODEL=mobiuslabsgmbh/faster-whisper-large-v3-turbo
SPEECH_MODEL_REVISION=0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf
```

`SPEECH_THREADS` (default 2) can be raised when the server has spare processor cores. On a busy 8 GB Mac, 4 threads took two to three times longer than 2.

Choosing English or Tamil is faster than Auto, which first has to find the language.

## Privacy and safety

- Only signed-in staff with Clinical Manage access can use it. CSRF, size and rate limits apply.
- The speech container has no internet route. Audio is held in memory only; neither audio nor text is logged or stored until the clinician saves the note.
- Whisper makes mistakes with medicine names, numbers and Tamil. Clinicians must check the text.
- Recordings are processed one at a time.
