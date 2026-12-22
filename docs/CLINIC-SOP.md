# Simple clinic SOP

## One-time setup

1. Add clinicians and their working hours in Clinic settings.
2. Choose **In-house pharmacy**: No for prescription only, Yes when medicines are supplied at the clinic. New clinics start with No; existing clinics retain medicine billing.
3. Save treatment names, units and rates in Treatments. Save medicine names and strengths/details in Medicines. For an in-house pharmacy, enter actual opening quantities with batch number and expiry, then add stock as new batches arrive.

## Each patient

1. Reception searches for the patient, or registers them with name, birth date, sex and phone. Optional Health history captures patient-reported conditions, prior treatments/issues, allergies, current medicines, operations and family history. Review and update it on return visits.
2. Give the patient a token. **Call next** follows arrival order. The doctor chooses **Start visit** on the called patient. Starting a checked-in appointment links its existing token and calls that patient when they are first in the queue. Finish or skip the current patient before starting a later waiting patient.
3. For a patient already in the clinic without a booking, open their patient page and choose **Record visit**. This reuses the clinician's open visit for today and respects any active queue token. Record the complaints and diagnosis. Use **Add treatment** to note the treatment, tooth/area, work done and next step. Untick **Add to bill** for a prepaid course or a free review. Optional medicines have dose, timing, duration, quantity and instructions, entered by the clinician.
4. Attach exported X-rays, before/after images or reports in the consultation. Choose the category and optional tooth/area. PNG, JPEG and PDF are supported, up to 10 MB per file and 30 files per visit. Unreadable or truncated images are rejected; validation preserves the original file. Patient, visit and date are linked automatically. Open an attachment to view the original; PDFs download. This is attachment storage, not image interpretation or direct machine import.
5. Save a draft during consultation. **Complete visit**, with **Prepare bill for reception** ticked, locks the clinical record, closes its queue token and puts it in Billing's **Ready to bill** list. For no-charge reviews, untick preparation or let billing select **No bill needed**. Use amendments for corrections to completed clinical text. Archive an incorrect file with a reason; its original remains in storage.
6. Reception chooses **Create bill** in Ready to bill. Treatment quantities come from the finished visit. Rates remain editable. With an in-house pharmacy, tick **Supply here** only for medicines actually supplied, then reduce the bill quantity if supplying less than prescribed. All bill rows for that prescribed medicine count toward its quantity limit, including manual items and saved charges. With an outside pharmacy, medicine charges and stock changes are disabled.
7. For a manually created bill, use **Prescription → Visit / prescription** to select the correct completed visit. Its prescription prints below the bill total. Clinicians can choose **Record visit** directly from the bill; saving a draft or completing the visit returns to the bill with entered items and rates retained. Complete the visit before attaching its prescription. Changing the patient clears the previous prescription.
8. Review items, payment/split payments and optional next appointment, then **Save bill**. Print the bill with its prescription, or print the prescription separately from clinical history. Draft bills do not reduce stock. Issued bills deduct unexpired batches; cancellation restores the original batches and returns allocated funds to patient advance.

## Records and backup

The patient page shows a dated **Visit history** with why the patient came, treatment/tooth and work performed, prescriptions, amendments and original X-ray/file links from every visit. **Open visit** opens that day's consultation record. Older bills without a linked clinical visit are listed separately as billed items; they do not prove what treatment work was performed.

Each visit retains the intake history as it was when that visit started. Later profile changes do not rewrite old visits. Bills retain their structured prescription snapshot; private treatment notes and free-text legacy clinical notes do not print on bills. One active bill is allowed for each structured visit; cancelling it releases the preparation request for review.

Attachments are stored as original bytes encoded in a separate database table, with metadata in a second table. Normal state responses carry metadata only, never image contents. Include the PostgreSQL database in the existing backup routine. Image storage increases backup size; monitor database disk usage and test restores. There is no unattended folder watcher, machine integration or AI diagnosis in this workflow.
