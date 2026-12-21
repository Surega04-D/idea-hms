# Simple reception queue

The workflow was compared with the pinned CARE source; see the
[CARE queue reference](../care-queue-reference.md) for the source links and the
deliberate clinic simplifications, including explicit walk-in attendance counts.

## Reception workflow

Open Queue and choose Add patient. Select an existing patient, or Register new patient to enter their details and give a token in one save. Tokens start at 001 each clinic day. A patient already waiting or currently called keeps the same token when added again.

Call next selects the earliest arrival. One token can be called at a time. Done completes that token; Completed patients may be added again at the end with a new token. Finished tokens and their times are retained in the attendance records. The queue screen contains Add patient, Call next and Done. Registration reuses the complete patient form: name, date of birth, sex, phone and optional address.

The page shows arrival time, actual waiting duration, call time and finish time. Times use Asia/Kolkata and a server-clock reference. Waiting durations update each second, while the queue refreshes every ten seconds. Refresh pauses while a patient form is open. Records is a separate tab with a date picker, total arrivals, walk-ins, appointment arrivals, completed and waiting counts, plus each token’s arrival, call, finish, status and wait times. Older preview rows with no arrival type remain marked Not recorded. There are no estimated consultation times, priority rules or per-dentist queues.

## Rules and access

- Appointment View grants queue visibility. Appointment Manage grants adding existing patients, Call next, Done, Skip and Remove. Registering a new patient also requires Patient Manage.
- Registration and token allocation share one transaction. The authenticated clinic write lock serializes token numbers and calls. Two receptionists cannot call separate patients simultaneously or give duplicate active tokens to the same patient.
- Tokens and all lookup IDs remain clinic scoped. Calls include the viewed queue date; stale-day requests reject. Closed or previous-day tokens cannot be changed through today's controls.
- Request-key replay returns the original operation instead of advancing the queue again. The unique clinic/date/token index protects daily numbering.
- Walk-in and Appointment are recorded explicitly. Adding an appointment arrival checks in its linked booking, and appointment check-in creates/reuses an attendance token. Cancelling a linked booking closes an active token. Completing a token does not write clinical notes or issue bills.
- Prior-day rows are retained. Today's queue starts afresh at the clinic date boundary; it does not rewrite prior-day statuses or carry tokens forward automatically.

## Upgrade and rollback

Back up the installation, apply [013-reception-queue.sql](013-reception-queue.sql), restart Moqui and refresh the versioned browser assets. Development startup creates the additive table automatically. Existing patient, appointment, clinical and billing rows are unchanged. Rollback can leave the queue table intact so attendance history is preserved.

## Verification

Browser/API coverage includes registration, existing-patient arrival, token order, simultaneous calls/arrivals, duplicate prevention, Done/Skip/Remove, replay, stale and foreign IDs, registration rollback, permissions/revocation, server-clock waiting durations, full registration fields, appointment arrival links, daily totals, historical records and form preservation during refresh. Fixtures use captured generated clinic identifiers and are cleaned afterward. Screenshots and runtime results remain ignored.

Validation: all 38 HMS browser/API regression tests passed, including six queue
scenarios. Source checks passed for 18 XML files and browser JavaScript modules.
The SQL migration was applied twice in a disposable schema and rolled back.
