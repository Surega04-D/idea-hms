# Clinical drafts, queue arrivals and follow-up booking

Back up PostgreSQL and preserve the installation settings before upgrading. Apply
[014-clinical-queue-workflows.sql](014-clinical-queue-workflows.sql), then restart
Moqui and reload the versioned browser JavaScript. The changes are additive and
the SQL can be applied again safely.

`Visit.revision` starts at 1 for existing records. Clinical save and completion
requests must include the revision the editor opened. A successful save increments
it; a stale or missing revision rejects without changing notes or completing the
appointment. Request-key replay remains safe. The browser keeps unsaved text on
conflict so staff can copy it before reopening the latest consultation.

`Appointment.followUpDate` records the original scheduling reminder date when Set
time books a follow-up. Rescheduling retains that association while leaving the
original clinical record unchanged. A cancelled or no-show booking releases the
clinical reminder again. Follow-ups from consultations and bills are grouped by
patient/date and suppressed when an active or completed appointment already
covers that date. Clinical reminders share only patient, doctor and date plus the
generic reason Follow-up with reception; clinical notes remain restricted.

Queue entries with an existing appointment keep that association until closed.
Checking in another appointment cannot silently replace it. An unlinked walk-in
token may still be linked to its first valid appointment, retaining its arrival
time and number. Not here skips a called token without counting it as Completed.

Follow-up-only clinical drafts display their saved date in history. Neither this
upgrade nor booking a follow-up rewrites completed clinical text. Existing visit
content, appointments, invoices, receipts and stock movements are retained.

Rollback can retain both added columns and their metadata. Reverting the service
also removes stale-editor protection, so coordinated service/browser rollback is
required. No production deployment is included in the PR workflow.
