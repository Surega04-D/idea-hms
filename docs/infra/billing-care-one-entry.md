# Treatment and prescription entry during billing

## User workflow

Choose the patient, add the consultation or service and price, enter care notes and any optional area / site under that item, add prescription medicine names and quantities, then Save bill. No separate visit or repeated treatment name is required. A saved prescription can still be reused through an optional collapsed section. The ordinary empty bill has no visit dropdown or Record visit button.

## Data and transaction rules

Private area / site and care notes are held on draft invoice lines. The invoice's care draft holds clinician attribution and normalized prescription rows. Drafts remain editable under draft-version checks; they do not publish permanent clinical history. Issuance creates one BillCareRecord keyed by invoice, containing only explicitly entered care details and the current patient health snapshot. Treatment names, units and quantities come from validated financial rows. An item without area / site or care notes is labelled as a billed item with work details not recorded; diagnoses, complaints and work descriptions are never inferred from charges.

Bill, clinical history, stock, payments, next appointment and request-id bookkeeping commit in the same clinic-locked transaction. Request replay does not create another care record. A financial cancellation retains the clinical record. Corrections use the existing append-only amendment journal with an invoice reference. An existing full consultation is never overwritten or automatically completed by billing. Issuing a care-bearing bill finishes only that patient's current Called token and its linked appointment; other patients and waiting tokens are unchanged.

Clinical Manage is required to enter or change prescriptions and treatment notes. Billing-only staff may issue a clinician's unchanged draft and receive the structured prescription instructions needed for dispensing/printing. They cannot read private area / site details, care notes or clinical history, change the clinical identity of an annotated treatment, remove it, or change the draft patient without clinician review. Clinical-only users can see and print bill-linked care without receiving its financial prices.

Prescription medicine rows do not need prices or dose/timing fields unless the clinician chooses to provide instructions. No clinical instructions are generated. For in-house supply, the existing canonical medicine identifiers, prescription quantity caps, explicit prices, stock/expiry checks and exact cancellation returns apply. Outside prescriptions create no medicine charge or stock movement.

## Deployment and verification

Additive schema changes: invoice careDraftJson, invoice-line tooth/workDone, bill-linked care records and an optional invoice reference on amendments. The local database was backed up before the schema update; no existing patient or clinical data was rewritten. Back up the target PostgreSQL database and restart Moqui to apply the matching entity/service/template changes. Deploy matching browser assets.

Regressions cover one-screen entry, editable drafts and issue, request replay, rollback, care-only treatment notes, medication quantities, partial clinic supply and stock returns, grants, clinic isolation, patient changes, background refresh and append-only corrections. Validation passed: `npm run check`, the complete 92-test Playwright suite, then 31 targeted tests after the final medicine-identity and supply guards. Both test runs had no failures, skips or retries. The targeted run includes browser and API checks for the saved medicine unit and untracked supply guards. Cleanup left zero generated test clinics, orphan care records, amendments, attachment records/data or visit billing requests. All six existing demonstration patients remain present. The daily instructions are kept separately in docs/CLINIC-SOP.md.

## Shared workflow for all clinics

The same billing and care flow applies to every clinic: choose a patient, add a consultation/service and price once, enter optional care notes, add any medicines, then save and print. Notes can describe the reason for a visit, findings, care given or advice. The area / site field is optional, including for a general consultation. It can also hold a tooth number when relevant. No specialty setup or duplicate visit entry is required.

Visit notes, patient history and file headings use general clinic language. Follow-ups select a doctor. Common units such as consultation, visit and session appear first; specialist units remain selectable. Uploads default to Report and also support Image, X-ray, Before, After and Other. Existing records retain their values. The internal tooth property continues to hold the optional area / site for backward compatibility; this generalization needs no schema migration.

Queue is a reception workflow even when the signed-in account also has clinical access: registration, tokens, Call next, Not here and Done. It has no Start/Open visit action. Calling a patient does not create a consultation or open a clinical form. Clinicians can deliberately open or resume care from the patient workspace, or enter care after consultation while billing. Existing clinical records stay available there.

Shared-clinic verification covered 57 unique affected regressions across the completed runs. After removing clinical entry from Queue, a final 42-test run passed with no failures, skips or flaky cases. It covers owner and receptionist queue screens, no consultation creation when calling/finishing a token, the clinician's patient-workspace entry, general consultation and therapy billing, stock/cancellation, uploads, permissions and clinic isolation. Cleanup left no generated test clinics or orphan care/file records; all six existing demo patients remain.

## Prescription directions and history views

Prescription entry asks for medicine and quantity without a Unit dropdown. Saved medicines retain their canonical stock unit automatically. A name-only prescription uses a generic internal item unit and prints quantity without inventing a tablet or liquid form. Existing saved units remain unchanged. Food timing is optional and restricted to Before food, After food or With food. An optional when-needed condition and the clinician's other instructions are stored independently. Both inline billing and full consultations preserve these JSON fields in drafts, final history, prepared billing sources and printed prescriptions. A full consultation may use an explicit when-needed condition instead of a repeating frequency; dose and duration requirements remain.

Patient care history has separate Visits & treatments, Prescriptions and Reports & images views. Each item retains its original patient/date/clinician association. Clinical notes and corrections stay with care records; prescriptions have their own print action; files show their original names, category and related care. Views work with keyboard arrows and retain their selection during refresh. There is no schema migration or rewrite of historical records for these changes.

Latest prescription/history verification: 58 affected browser/API tests passed, followed by an additional focused mobile check. Coverage includes food/when-needed directions in draft edit and issue, full consultation source propagation, printed prescriptions, separate history views, keyboard navigation, canonical stock units, cancellation, permission boundaries and file associations. Desktop and 390-pixel mobile screenshots were inspected. Test cleanup again left zero generated clinics or orphan records, with the six demo patients preserved.

## Direct patient files

Reports & images now has Add report / image for clinical managers, including on an empty patient record. Upload a PNG/JPEG or PDF up to 10 MB directly to the patient; optionally link an existing consultation or bill-linked care record. Patient-mode uploads can append files to completed care without modifying its notes, revision, prescription, bill or queue. The original consultation upload path keeps its in-progress requirement. A nullable ClinicalAttachment invoiceId field links billed care; existing attachments are preserved. The local PostgreSQL database was backed up and its dump verified before applying the additive schema change.

The existing clinic lock, permissions, CSRF, request replay, byte validation, bounded image decoding and authenticated download path apply. Patient and optional care lookups verify clinic ownership and patient identity. Doctors may link their own care and archive their own standalone uploads; original bytes remain after archive. Metadata shows the original file name/category, added date/uploader and optional related care. State does not expose file bytes. The staff SOP documents the direct upload steps.

Direct-file verification covered 35 unique affected checks, including three new upload/link/access cases. The first run passed 34 cases; the final three-case run passed after shortening a generated test workspace ID to its permitted length. Direct patient image/PDF downloads preserve original bytes, links cannot cross patient or clinic boundaries, read-only users cannot upload, and archived originals remain stored. Desktop/mobile upload views were inspected.
