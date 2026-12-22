# Treatment and prescription entry during billing

## User workflow

Choose the patient, add the treatment and price, enter tooth/work notes under that item, add prescription medicine names and quantities, then Save bill. No separate visit or repeated treatment name is required. A saved prescription can still be reused through an optional collapsed section. The ordinary empty bill has no visit dropdown or Record visit button.

## Data and transaction rules

Private tooth/work notes are held on draft invoice lines. The invoice's care draft holds clinician attribution and normalized prescription rows. Drafts remain editable under draft-version checks; they do not publish permanent clinical history. Issuance creates one BillCareRecord keyed by invoice, containing only explicitly entered care details and the current patient health snapshot. Treatment names, units and quantities come from validated financial rows. An item without tooth/work notes is labelled as a billed item with work details not recorded; diagnoses, complaints and work descriptions are never inferred from charges.

Bill, clinical history, stock, payments, next appointment and request-id bookkeeping commit in the same clinic-locked transaction. Request replay does not create another care record. A financial cancellation retains the clinical record. Corrections use the existing append-only amendment journal with an invoice reference. An existing full consultation is never overwritten or automatically completed by billing. Issuing a care-bearing bill finishes only that patient's current Called token and its linked appointment; other patients and waiting tokens are unchanged.

Clinical Manage is required to enter or change prescriptions and treatment notes. Billing-only staff may issue a clinician's unchanged draft and receive the structured prescription instructions needed for dispensing/printing. They cannot read private tooth/work notes or clinical history, change the clinical identity of an annotated treatment, remove it, or change the draft patient without clinician review. Clinical-only users can see and print bill-linked care without receiving its financial prices.

Prescription medicine rows do not need prices or dose/timing fields unless the clinician chooses to provide instructions. No clinical instructions are generated. For in-house supply, the existing canonical medicine identifiers, prescription quantity caps, explicit prices, stock/expiry checks and exact cancellation returns apply. Outside prescriptions create no medicine charge or stock movement.

## Deployment and verification

Additive schema changes: invoice careDraftJson, invoice-line tooth/workDone, bill-linked care records and an optional invoice reference on amendments. The local database was backed up before the schema update; no existing patient or clinical data was rewritten. Back up the target PostgreSQL database and restart Moqui to apply the matching entity/service/template changes. Deploy matching browser assets.

Regressions cover one-screen entry, editable drafts and issue, request replay, rollback, care-only treatment notes, medication quantities, partial clinic supply and stock returns, grants, clinic isolation, patient changes, background refresh and append-only corrections. Validation passed: `npm run check`, the complete 92-test Playwright suite, then 31 targeted tests after the final medicine-identity and supply guards. Both test runs had no failures, skips or retries. The targeted run includes browser and API checks for the saved medicine unit and untracked supply guards. Cleanup left zero generated test clinics, orphan care records, amendments, attachment records/data or visit billing requests. All six existing demonstration patients remain present. The daily instructions are kept separately in docs/CLINIC-SOP.md.
