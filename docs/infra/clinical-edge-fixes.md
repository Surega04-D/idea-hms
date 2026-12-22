# Clinical, queue and billing edge-case fixes

## Prescription quantities

Before: a visit prescribing 6 tablets correctly rejected a linked row for 7, but selecting the same medicine as a manual bill item allowed 7 and deducted 7 from stock. Duplicate rows and account charges could also avoid per-source checks.

After: visit-linked bills validate the total supplied quantity per prescribed medicine against the authoritative visit record. Validation covers manual rows, duplicate rows, saved account charges, draft updates, checkout and issuance of drafts saved by an earlier version. Medicine names and units are checked against the original prescription and current catalogue. Rejected operations leave stock, bill status, payments and invoice numbering unchanged. Ordinary standalone medicine sales retain their existing workflow.

## Appointment and queue synchronization

Before: starting a checked-in appointment without calling its token created a visit with no queue link. Completing it left the patient Waiting.

After: the server resolves the appointment's active check-in and links it to the visit. A waiting token can start only in arrival order and with no other patient Called. The clinic write lock protects simultaneous starts. Completion closes the linked token. Older unlinked appointment visits can resolve their own original active check-in on completion, scoped by clinic, appointment, patient and visit date.

No bulk rewrite of historical queue or clinical records is performed. The local database check found zero existing completed visits with stale active appointment tokens.

## X-ray image validation

Before: a 33-byte PNG header passed the metadata checks and was saved as an X-ray, but its downloaded image could not be displayed.

After: accepted PNG/JPEG images must decode actual pixel data without read warnings. The existing size/dimension limits run first, and decoding uses a bounded destination raster through source subsampling. Stored and downloaded original bytes remain unchanged. Header-only and truncated uploads create no attachment metadata or content records. PDF handling and the existing 10 MB/file and 30-file/visit limits remain unchanged.

## Verification

The three reproduction tests failed on the old application. All eight focused regressions passed after the changes, covering browser/API reproduction, FIFO/concurrent starts, old unlinked visits, duplicate/saved-charge/legacy-draft supply limits, standalone sales and cancellation returns, and valid/truncated PNG/JPEG uploads. Test images are generated fixtures containing no patient information.

Full-suite results and fixture cleanup are recorded in the PR evidence after the final run. There is no schema migration or new dependency. Deployment requires restarting the Moqui app after pulling the service changes.
