# Idea HMS clinic workflow

## Who does what

| Role | Work |
|---|---|
| SaaS administrator | Create and edit clinic accounts, manage their logins and login limits, record yearly renewals, suspend/reactivate; account details and totals only |
| Clinic Owner | Clinic setup, staff, doctor availability, all records, bill cancellation, advance refunds |
| Reception / Cashier | Patient registration, appointments, check-in, bills, receipts, dues and advances |
| Doctor | Patient demographics, appointments, consultations and clinical history; no billing data |

The owner can create more roles in Clinic settings, Roles, such as Nurse or Accountant. A role has a name, a type (staff, or doctor who can be booked and treats patients) and module permissions. Editing it changes access at once for everyone who has it. Its type cannot change, and it cannot be removed, while active staff have it.

Reception does not receive clinical visit notes unless the owner grants Clinical history access. Disabled staff lose clinic access even if they are already signed in.

## New clinic accounts

Choose **Create account** from sign-in, enter clinic details and a unique workspace ID, then create the owner account using an email and password. Sign in as that owner to set up staff and appointment hours. The installation account `owner` is the SaaS administrator; see [Tenant accounts](TENANTS.md).

## Patients

Open Patients and search by name, phone or patient ID before registering. The phone must be a 10-digit mobile number; +91 or 0 in front is accepted. The same name and phone number cannot be registered twice; the message links the existing record. If two other details match, such as phone and birth date for twins, the form warns first and staff can choose Save as new patient. Select Register patient and enter name, birth date, sex, phone and optional address. The server assigns an `IH-00001` style ID. The patient page contains Patient details, Appointments, Visits & clinical history, and Bills & balance, according to your role.

One patient record is reused for every future visit. Edit demographic details from Patient details. Clinical information belongs to the visit record.

## Reception queue

Open Queue → Add patient. Choose an existing patient or Register new patient, then Give token. The patient joins the end of today's queue; token numbers restart each day.

Call next displays the next patient's token and name. When that patient finishes, choose Done, then Call next again. If the called patient is absent, choose Not here to skip them without counting a completed visit. If a skipped or removed patient comes back, add them again with the same appointment; they get a new token. Queue registration uses the same full patient form as Patients. Arrival and call times are recorded automatically, and waiting duration updates live. Choose Walk-in or link today’s Appointment when adding an existing patient. Appointment check-in also gives a token automatically. A token linked to one appointment cannot be reassigned to another while active. Open Records to review daily walk-ins, appointment arrivals and completed visits, or choose an earlier date.

## Appointments

In Clinic settings, the owner creates staff accounts and doctor availability. Configure each working weekday, opening time, closing time and slot length. Edit moves the original doctor/day when either is changed; an existing destination is rejected. Remove stops offering that working day for new bookings. Existing appointments remain available to review or reschedule.

Select Book appointment from Overview, Appointments or a patient page. Choose patient, doctor, date and an available slot, then Confirm appointment. The server checks clinic ownership, doctor availability, slot alignment and overlapping doctor/patient bookings in a locked transaction.

Reception can check in a patient, reschedule a booked appointment, cancel or mark no show. Cancellation releases its slot while retaining the appointment history. All appointment times use Asia/Kolkata.

## Consultation and clinical history

On the appointment date, the assigned doctor selects Start visit. The owner may also start it. One appointment has one consultation.

Record presenting complaints, relevant history, allergies, vitals, diagnosis, prescription/treatment, plan/advice and optional follow-up date. Save draft while consulting. Complete visit requires complaints and diagnosis, completes the appointment and locks the original clinical record.

Draft saves and completion check the revision opened by the editor. If someone
else saved first, the stale save is rejected and typed notes remain in the drawer
for copying before refreshing and reopening the latest record. Completed notes
remain locked. A draft containing only a follow-up date still shows that date in
clinical history.

Consultation follow-up dates also appear in Appointments as Time not set. Staff
with Appointment Manage access can choose Set time and book a real slot. Reception
sees scheduling fields without clinical notes. Reminders from consultations and
bills are grouped by patient/date. A linked or same-day booking covers the reminder;
moving it preserves that coverage without changing the original clinical record.
Cancelling or marking that booking No show releases the clinical reminder again.
Changing a draft's follow-up date does not cancel an existing booking; manage
booked times in Appointments.

Open the patient's Visits & clinical history tab for previous records. The treating doctor or owner can add a dated amendment to a completed visit; the original record stays unchanged. Prescriptions here are documentation, without inventory/dispensing or drug interaction decision support.

## Medicines and stock

In Medicines, select Add medicine and choose its unit and rate. Enter Opening stock, Batch number and Expiry date for the stock already on hand. Leave opening stock at zero to set up the name first. Use Add stock for further batches or more quantities of an existing batch with its same expiry.

Stock shows each batch's opening quantity, current balance and expiry. Available stock excludes expired batches. A medicine's unit stays fixed after stock is recorded; add another medicine for a different unit.

Select a saved medicine while billing. Saving a draft leaves stock unchanged. Issuing a bill reduces stock from the earliest-expiring valid batches and shows their details on the invoice. Insufficient or expired stock prevents issue without collecting payment or saving a linked appointment. Cancelling the issued bill returns the exact quantities to those batches once. A returned expired batch remains unavailable for billing.

For medicines created before stock tracking, enter the physical opening count using Add stock. Existing historical bills are retained; cancelling an old bill that never deducted stock does not create new stock.

## Bills and credit accounts

Open Billing → Invoices or the patient account and select Create bill. The full-page form selects saved Treatments/Medicines or custom items, quantities and bill-specific rates. Enter any payment received, optionally split across methods, and choose Save bill to issue and record those payments together. Only issuing assigns a permanent sequential invoice number and adds to dues.

Save draft bill keeps the items, planned payments and optional next appointment without collecting money or adding dues. Open that draft and select Edit draft to correct the patient, items, quantity, rate, due date or planned payments. Save draft changes keeps the same draft. Save & issue bill finishes it in one transaction. Issued and cancelled invoices cannot be edited. A draft changed by another user must be reopened before saving.

Existing draft items retain their saved catalogue description, unit and price even when the master item changes or is archived. Reselect a catalogue item to load its current quote. Removing saved account charges from a draft releases them to the patient's account; changing the patient also requires removing or replacing the next-appointment link.

If you navigate away with unfinished entries, Create bill offers Resume bill or Discard and start new. Entries remain in memory only and are lost on a full reload after the browser's unsaved-work warning.

Collect payment on an issued bill. Enter the amount, Cash/UPI/Card/Bank transfer and optional reference. These methods record payments received; there is no payment-gateway integration or automatic UPI/bank verification.

Example: issue a ₹1,000 bill and record ₹600. The bill becomes Part-paid and ₹400 stays due. Record another ₹400 to clear it. Partial payment does not close the patient's ongoing ledger.

When a patient pays toward the whole pending balance, open their account and choose Collect balance. Enter any amount: the oldest unpaid bills are cleared first and any extra becomes advance. Collect payment on a row still pays that one bill. Record payment on Accounts works the same way for the patient you pick.

Overpayments, and Record advance when nothing is owed, create available patient credit. Choose Apply advance on another issued bill to use it. Dues and advances are shown separately: an unapplied advance does not silently pay a bill.

Paid, Part-paid and Unpaid are calculated from receipt allocations, never manually selected. Totals and balances are calculated server-side using decimal amounts. Duplicate submissions with the same request key do not create a second payment.

The owner can cancel a bill with a reason. Its number, items and total remain preserved; payment allocations are reversed, returning the money to patient advance. Refund advance records money returned to the patient and requires a reason. Refunds cannot exceed available advance. Original receipts are retained.

## Printing and follow-up

Open a bill or receipt and select Print. Choose the paper size and print template above the bill. A4 and A5 offer Classic, Centred, Compact for long bills, and Own letterhead. 3 inch (80 mm) and 2 inch (58 mm) rolls offer Standard and Text only; they print in black, and the page is as long as the bill. Select the same paper in the browser's print window. The lists start at the clinic default, and a different choice lasts until the page is reloaded. The owner sets the default paper and template, clinic logo, letterhead images, colour and closing message in Clinic settings, Bill print design; they apply on every computer. Own letterhead prints the uploaded header image at the top of the first page and the footer image at the end; without a header image it leaves blank space for pre-printed paper (45 mm on A4, 32 mm on A5). It keeps the GSTIN and leaves out the logo. The clinic name leads the sheet and Idea HMS appears only in the footer. The print view includes clinic details and patient identity, without the navigation controls. Use the browser's Save as PDF to keep an electronic copy.

A bill can record a date-only follow-up, book an available time with Appointment Manage access, or link an existing appointment. Date-only notes appear in Appointments as Time not set. Editing a bill's appointment link does not cancel a real booking; manage that booking in Appointments. The bill shows the linked booking's current date, time, dentist and status, including for billing staff without access to the appointment list.

Return to the same patient record for the next appointment, prior history or outstanding dues. Backup-IdeaHms.ps1 saves a PostgreSQL dump under .local/backups; keep a protected off-device copy plus the installation settings.

## Consultation to bill

See [Simple clinic SOP](CLINIC-SOP.md) for the complete reception, consultation,
X-ray, prescription and billing workflow. A called walk-in can start a clinical
visit without an appointment. Completing the linked visit closes its queue token
and optionally prepares a billing request. Reception confirms actual medicine
supply; prescription quantities are never an automatic stock deduction.
