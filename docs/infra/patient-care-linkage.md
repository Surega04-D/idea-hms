# Patient care history and prescription links

## Gaps addressed

- Patient details hid clinical care behind another tab, while a manually created bill could not select a completed prescription unless it came from the prepared-bill flow.
- A clinician could not start a visit directly from a patient record or a partly entered bill. The server required a queue entry or appointment.
- Older standalone bills had no clinical notes to explain what was actually performed. Financial line items must not be treated as clinical evidence.
- The invoice print page retained the desktop sidebar margin (238 px in the reproduction), leaving unused paper width.

## Result

The patient profile now includes a dated visit history with complaints, diagnosis, each treatment and tooth/area, work done, next step, prescription, amendments and original attachment links. Record visit starts or reopens the clinician's current-day open consultation without requiring a separate booking. Any active queue entry is resolved on the server; FIFO and the clinic write lock still apply.

Manual bills always show a Prescription section. Staff choose the patient's correct completed visit and preview the prescription before saving. Completed visits are available even when the clinician did not request a prepared bill. Existing bill items, quantities and edited rates are retained. A clinician may record care from the bill, save a visit draft, continue it, then complete it and return to billing. A background state refresh updates the visit choices without replacing the bill form or losing focus. Changing patient removes the prior clinical link and prescription.

Issued invoices retain their saved prescription snapshot. New visits do not rewrite older bills. Older bills without a visit are labelled as billed items with missing clinical notes. No historical treatment facts or X-rays are invented from charges.

The printed invoice uses the paper width without a sidebar spacer. Structured prescription instructions appear below the bill total; private clinical notes and intake health history remain off the invoice.

## Access and deployment

Clinical View is required for the patient care timeline and file links. Clinical Manage is required to create or edit visits. Billing users receive only completed-visit identifiers, clinician/date, billable item fields and structured prescription instructions; they do not receive private work notes, health history or attachments. All sources and writes remain clinic-scoped, and the existing prescription supply limits and stock rules apply.

No schema migration or dependency change is required. Restart the Moqui app after pulling the service/template changes.

## Verification

The focused regression file covers direct visit creation/reuse, dated RC/RP records and X-rays, prescription selection without a prepared bill, draft/issue printing, consultation from a partly entered bill, patient switching, billing-only permissions, clinic isolation and queue order, honest bill-only history, immutable issued bills, mobile width, and refreshing prescriptions without losing entered rates or focus. Fixtures use generated clinics and synthetic clinical text and images. Full-suite results and fixture cleanup are recorded in the PR evidence.
