# HMS workflow audit repairs

## Reproduced defects

| ID | Before | Repair |
|---|---|---|
| HMS2-001 | Changing the doctor/day in Edit availability left the original working day bookable. | Send the original key, move it transactionally and reject an occupied destination. |
| HMS2-002 | Create bill silently replaced unfinished entries after navigation. | Offer Resume or Discard and start new; retain entries in memory. |
| HMS2-003 | Background refresh rebuilt the bill form and removed input focus/selection. | Update state and totals without replacing the active editor; revoked billing access still removes it. |
| HMS2-004 | Patient age differed across browser time zones near the birthday. | Calculate both dates in the clinic calendar, Asia/Kolkata. |
| HMS2-005 | Billing-only staff saw a saved Booked snapshot after a linked appointment moved or was cancelled. | Return a minimal current linked-booking projection without exposing the appointment list. |
| HMS2-006 | A late hold frame could leave the login hover animation permanently at its halo. | Keep scheduling through the hold/reveal boundary, then stop once settled. |

## Missing workflows added

- **Edit draft:** full-page correction of patient, items, rates, quantities, due date and planned split payments. Save preserves the draft; Save & issue records payments atomically. Revision checks reject concurrent stale edits. Issued/cancelled invoices stay locked. Stored item snapshots survive master changes and archival.
- **Remove working day:** owner-only removal stops new bookings without deleting booked appointments or history. Moving availability to an occupied day is rejected without losing the original hours.

Draft edits release/reassign account-charge reservations in the same transaction. Invalid amounts roll back. Real appointments are retained when a bill link is removed or replaced. Clinic ownership, current grants, request-key replay and clinic write-lock rules continue to apply.

## Verification

The original eight regression scenarios failed on the baseline and then passed after the repair. Additional coverage checks destination collisions, restricted removals, access revocation, charge-release rollback, stale issuing, foreign draft-line IDs and cancelled-invoice locks. Desktop/mobile editor captures remain under ignored output/qa.

The instrumented login probe completed 10 natural holds and 3 forced late-frame holds with zero stalls. The permanent browser test also verifies that rendering stops when settled and reduced motion remains static.

`npm run check` passed. The complete `npm test` browser/API suite passed all 26 tests in 9.7 minutes, with no skipped or flaky tests. The expanded draft-edit scenario passed again afterward, including date-only dentist retention and desktop/mobile layout checks. All fixtures use generated clinics and fictional patients, and cleanup uses their captured exact identifiers. No existing clinic data is rewritten.

Deployment requires the additive draft revision column documented in [migration 011](migrations/011-draft-editing-and-workflow-repairs.md). Restart Moqui after the service/entity/template upgrade. Runtime artifacts and credentials are excluded from the PR.
