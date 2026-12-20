# idea HMS clinic workflow

## Who does what

| Role | Work |
|---|---|
| SaaS administrator | Register/manage tenant access and suspend/reactivate clinics; account metadata only |
| Clinic Owner | Clinic setup, staff, doctor availability, all records, bill cancellation, advance refunds |
| Reception / Cashier | Patient registration, appointments, check-in, bills, receipts, dues and advances |
| Doctor | Patient demographics, appointments, consultations and clinical history; no billing data |

Reception never receives clinical visit notes from the API. Disabled staff lose clinic access even if they are already signed in.

## New clinic accounts

Choose **Create account** from sign-in, enter clinic details and a unique workspace ID, then create the owner account using an email and password. Sign in as that owner to set up staff and appointment hours. The installation account `owner` is the SaaS administrator; see [Tenant accounts](TENANTS.md).

## Patients

Open Patients and search by name, phone or patient ID before registering. Select Register patient and enter name, birth date, sex, phone and optional address. The server assigns an `IH-00001` style ID. The patient page contains Patient details, Appointments, Visits & clinical history, and Bills & balance, according to your role.

One patient record is reused for every future visit. Edit demographic details from Patient details. Clinical information belongs to the visit record.

## Appointments

In Clinic settings, the owner creates staff accounts and doctor availability. Configure each working weekday, opening time, closing time and slot length.

Select Book appointment from Overview, Appointments or a patient page. Choose patient, doctor, date and an available slot, then Confirm appointment. The server checks clinic ownership, doctor availability, slot alignment and overlapping doctor/patient bookings in a locked transaction.

Reception can check in a patient, reschedule a booked appointment, cancel or mark no show. Cancellation releases its slot while retaining the appointment history. All appointment times use Asia/Kolkata.

## Consultation and clinical history

On the appointment date, the assigned doctor selects Start visit. The owner may also start it. One appointment has one consultation.

Record presenting complaints, relevant history, allergies, vitals, diagnosis, prescription/treatment, plan/advice and optional follow-up date. Save draft while consulting. Complete visit requires complaints and diagnosis, completes the appointment and locks the original clinical record.

Open the patient's Visits & clinical history tab for previous records. The treating doctor or owner can add a dated amendment to a completed visit; the original record stays unchanged. Prescriptions here are documentation, without inventory/dispensing or drug interaction decision support.

## Bills and credit accounts

Create bill from the patient page or Billing & dues. Add descriptions, quantities and actual clinic prices. Save draft, review the calculated total, then Issue bill. Only issuing assigns a permanent sequential invoice number and adds to dues. Drafts are excluded from dues.

Collect payment on an issued bill. Enter the amount, Cash/UPI/Card/Bank transfer and optional reference. These methods record payments received; there is no payment-gateway integration or automatic UPI/bank verification.

Example: issue a ₹1,000 bill and record ₹600. The bill becomes Part-paid and ₹400 stays due. Record another ₹400 to clear it. Partial payment does not close the patient's ongoing ledger.

Overpayments and Record advance create available patient credit. Choose Apply advance on another issued bill to use it. Dues and advances are shown separately: an unapplied advance does not silently pay a bill.

Paid, Part-paid and Unpaid are calculated from receipt allocations, never manually selected. Totals and balances are calculated server-side using decimal amounts. Duplicate submissions with the same request key do not create a second payment.

The owner can cancel a bill with a reason. Its number, items and total remain preserved; payment allocations are reversed, returning the money to patient advance. Refund advance records money returned to the patient and requires a reason. Refunds cannot exceed available advance. Original receipts are retained.

## Printing and follow-up

Open a bill or receipt and select Print. The print view includes clinic details and patient identity, without the navigation controls. Use the browser's Save as PDF to keep an electronic copy.

Return to the same patient record for the next appointment, prior history or outstanding dues. Backup-IdeaHms.ps1 saves a PostgreSQL dump under .local/backups; keep a protected off-device copy plus the installation settings.
