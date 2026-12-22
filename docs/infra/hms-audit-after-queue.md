# HMS audit after reception queue

Original audit: local runtime `http://localhost:4180` against merged main commit
`404b0fe3011a2f16143c4a54ee258b69d29b96bc` (PR #9). The audit changed no application
code or existing clinic records. All reproduction data uses generated temporary
clinics and fictional patients, removed by captured clinic and user identifiers.

## Confirmed bugs

### HMS3-001: A stale consultation editor can erase newer saved notes

Priority: P1, clinical data loss.

1. Open the same in-progress consultation in two editors.
2. Save a diagnosis and plan from the first editor.
3. Save the second editor's older contents, where those fields are still empty.

The second save succeeds and clears the newer diagnosis and plan. The reproduction
uses the actual `visit.save` API with the same full-form values a stale drawer
would send. A clinic write lock serializes the requests, but does not detect an
editor based on an older revision. This affects drafts, not immutable completed
visits.

Source: `ClinicServices.xml:530-542`; `visitForm` in `app.js`.
The service overwrites every clinical field without an expected revision.

Recommended repair: add consultation revision checks to draft saves and completion;
reject stale submissions while keeping the unsaved editor contents available for
review. Do not silently merge or discard clinical text.

### HMS3-002: A second appointment check-in replaces an active token's booking

Priority: P2, attendance/queue correctness.

1. Give one patient two non-overlapping appointments on the same clinic day.
2. Check in the first appointment, creating its waiting token.
3. Check in the second appointment before the first token is finished.
4. Cancel the second appointment.

The second check-in reuses the active token and overwrites its appointment link.
Cancelling that second booking cancels the only active token, while the original
appointment remains Checked in. The patient disappears from the waiting queue.

Source: `ClinicServices.xml:409-424` and `510-515`.

Recommended repair: retain the original active booking association and reject or
explicitly resolve a second check-in. Cancellation must not remove an arrival
that still belongs to another active checked-in appointment.

### HMS3-003: A saved follow-up-only draft hides its follow-up date

Priority: P2, saved clinical information hidden.

Save an in-progress consultation with only Follow-up date filled. The save is
accepted and the API retains the date, but the history card says clinical notes
have not been saved and shows no follow-up. Reopening the consultation recovers
the date; it is hidden from the summary rather than deleted.

Source: `app.js:898-913`. The renderer tests only the seven text-note fields before
rendering the block that also contains Follow-up.

Recommended repair: render a saved follow-up even when all text-note fields are
empty, and keep the empty-draft message accurate.

## Confirmed workflow gaps

### HMS3-004: Reception cannot skip an absent called patient through the UI

After calling token 001 while token 002 waits, the current-patient card offers
only Done. Another Call next request rejects with "Finish or skip the current
token before calling another patient", but no Skip action is available on screen.
Marking the absent patient Done instead records a Completed token and inflates
the completed attendance count. The backend `queue.skip` action already works.

Source: `app.js:467-477`; `ClinicServices.xml:456-471`.

A small Not here/Skip option could expose the existing workflow while keeping the
main queue controls simple. This is a missing UI workflow, not a failure of the
backend skip operation.

### HMS3-005: Consultation follow-ups do not reach Appointments

Complete a consultation with a future Follow-up date. The clinical record keeps
that date, but neither an appointment nor a Time not set follow-up appears for
the patient on that date. Date-only follow-ups saved during billing do appear.

Source: `ClinicServices.xml:73-86` builds appointment reminders from invoices only;
`536` saves the separate clinical date.

This is a workflow gap, rather than a broken promise of automatic booking. A
clinic-friendly extension would show the clinical date as Time not set, deduplicate
it against actual bookings and billing notes, and require staff to choose a real
time. It should expose only scheduling fields to reception, not clinical notes.

## Verification and evidence

- Source guards pass for 18 XML files, internal services, POST/CSRF, browser headers,
  secret exclusions and browser JavaScript modules.
- Existing regression suite: **38 passed in 11.8 minutes**, with no failures or
  skips. Its result file is `output/qa/results.json`.
- Four initial targeted browser/API probes reproduced HMS3-001, HMS3-003,
  HMS3-004 and HMS3-005. A separate probe reproduced HMS3-002.
- An early repeat ran alongside the full suite and hit the intentional local
  sign-in rate limit during fixture setup. That setup failure is not classified
  as an application bug. Final confirmation ran sequentially after the suite and
  reproduced all five findings with five corresponding assertion failures and no
  fixture/setup failure. Results are in `output/qa/audit3-confirm.json`.

Permanent regression command, covering the five findings and related booking and
concurrency cases:

```sh
npx playwright test tests/clinical-queue-repairs.spec.cjs
```

The original deliberately failing probes asserted the desired behavior against
the audit baseline. They remain under ignored `.local`; the permanent regression
above is included in the normal test suite.
Generated screenshots and results stay under ignored `output/qa`; they contain
only fictional fixture records. No credentials or runtime evidence are added to Git.

Coverage includes authentication, tenant/module access, patients, availability and
appointment conflicts, queue ordering/history, consultation drafts/completion and
amendments, invoices/draft edits, split payments, advances/refunds, cancellation,
medicine batches/expiry/stock returns, printing, mobile layout and login animation.
Passing existing tests does not cover every possible workflow, as the additional
reproductions demonstrate. This is a local functional audit, not production load
testing or external payment integration testing.

## Resolution

The repair adds revision checks for clinical draft saves and completion, preserves
typed text when a stale editor is rejected, and displays follow-up-only drafts.
Active queue tokens retain their original appointment link. Reception can choose
Not here to record Skipped rather than Completed.

Clinical follow-ups now share the existing Time not set and Set time workflow.
Only scheduling fields reach reception. Patient/date deduplication covers bill
notes and actual bookings. The original reminder date stays associated with Set
time, billing and regular appointment bookings when they move. A cancelled or
no-show booking releases the clinical reminder without modifying clinical text.
Stale follow-up dates, repeat bookings, foreign records and missing appointment
grants reject server-side.

The new permanent `tests/clinical-queue-repairs.spec.cjs` covers these cases, API
replay and concurrent saves, stale completion, unsaved browser text, queue arrival
preservation, mobile queue layout, and unchanged completed clinical records after
follow-up booking/rescheduling. Its eight targeted scenarios passed. The final complete
regression run passed all 46 tests in 11.6 minutes, without failures, skips
or retries. Source guards and staged diff checks passed. The queue fixture now
reads the clinic date before each test, avoiding yesterday's captured date when a
run crosses midnight. The final run used temporary idle-sleep inhibition after
an earlier run encountered long timeouts.

Apply [migration 014](migrations/014-clinical-queue-workflows.md) and refresh the
browser after the service/entity/template restart. The local database was backed
up before applying it. Applying the migration twice in a disposable schema retained
the fixture's clinical text and revision default; that schema was rolled back.
