# HMS audit repairs

The local functional audit reproduced five application failures and one time-dependent acceptance failure. These repairs preserve existing records and require no schema migration.

| Finding | Cause | Repair |
| --- | --- | --- |
| Disabled doctors appeared as `Clinician` on past visits and amendments | Historical names came from the active staff list | Return a clinic-scoped `memberNames` map containing display identity, while keeping `members` restricted to active staff for management and booking |
| Staff could not sign in with the password submitted during account creation if it had surrounding spaces | The generic text helper trimmed credentials | Validate passwords separately and pass their exact text to native account services |
| Matching new-password fields failed confirmation when they had surrounding spaces | New/current passwords were trimmed while confirmation and login were not | Preserve exact current/new password text consistently with signup and login |
| Book appointment offered a patient-conflicting time with another dentist | The dropdown checked only doctor occupancy | Check both patient and doctor overlaps and rebuild slots when the patient changes |
| Appointment actions accepted a slot boundary plus seconds or subseconds | Whole-minute duration truncated the fractional offset | Reject nonzero seconds/nanoseconds in the shared booking/reschedule validator |
| An appointment ending after midnight could bypass closing time | Comparing only the end's time-of-day lost its date | Compare the end against the same day's closing datetime |
| The clinic workflow test failed after the last available appointment slot of the day | It always required a future booking today | Simulate 23:59 in the browser, book two days ahead, then move only the captured fixture to the real clinic day for the consultation portion |

## Access and data behavior

`memberNames` contains only user IDs and display names from the authenticated clinic. It does not include disabled staff roles, permissions or account records. Disabled users remain absent from active staff choices, cannot receive new appointments and lose access through existing sessions.

The password change does not alter existing passwords or hashes. Accounts previously created with trimmed input continue to use their existing saved password. New passwords are preserved exactly; username normalization and password strength checks remain in place. Native Moqui services still handle authentication and password storage.

Booking validates exact minute-aligned slots on both create and reschedule. The UI excludes another patient's occupied doctor slot and the selected patient's occupied slot with any doctor. The appointment being rescheduled remains excluded from its own conflict check. Cancelled/no-show appointments continue to release their slots.

The expanded test run also exercised the existing login/signup rate limits. Test helpers retry only HTTP 429 responses, with backoffs matching the proxy's configured limits; application failures and CSRF denials are still asserted directly. Production rate limits remain unchanged.

## Regression evidence

Before implementation, all five new regression scenarios failed against the running application, and the existing clinic workflow failed with a simulated 23:59 browser clock. These checks exercise the real browser/API behavior, rather than inspecting source strings.

`tests/audit-regressions.spec.cjs` covers historical visit/amendment identity, continued disabled-account denial, active booking eligibility, tenant isolation of display names, exact staff credentials, owner signup/password-change round trips, whole-second/subsecond slot rejection, patient changes in the booking form and rescheduling to an appointment's own slot.

`tests/clinic-workflow.spec.cjs` retains the existing booking, clinical, ledger, access, printing and mobile assertions. Its isolated appointment fixture is moved by its captured appointment and clinic identifiers, without changing the application/server clock or existing clinic records. Generated fixture records are removed after testing; credentials and traces stay outside Git.

Final local validation: `npm run check` and `git diff --check` passed; `npm test` completed with **16 passed in 8.6 minutes**. This includes all audit regressions, the simulated late-night workflow, session recovery, tenant/module isolation, catalogue pricing, accounts, split payments, follow-ups, printing and mobile checks. The added midnight-overflow regression also failed before its repair and passed afterward.
