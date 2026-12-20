# Optional next appointment during billing

Create bill includes an optional Next appointment section. Staff can record a date
note without creating a calendar booking, select an existing upcoming appointment
for that patient, or choose a dentist and an available time to book the next visit.
The bill, including print output, and the patient account show the follow-up.
Date-only follow-ups also appear in Appointments with status Time not set.
Appointment managers can choose Set time to convert the note to a booked slot.
Existing appointments show their current time/status when calendar access permits.

New bookings use the same clinic-scoped validation as the Appointments module:
active dentist, configured hours, slot boundaries, future time, and both dentist
and patient collision checks. Booking and bill/payment writes share one clinic
lock and transaction. A conflicting slot rejects the complete save. Request-key
replay cannot create another appointment or payment.

Billing Manage permits a date note. Linking an existing appointment additionally
requires Appointment View; booking a time requires Appointment Manage. Owner
permissions include both. No separate scheduling permission is granted by billing.

A selected time is booked immediately when either Save bill or Save draft bill is
used. Draft payment plans still record no money until issue. Issuing a draft never
books its appointment again. Cancelling a bill does not cancel an appointment;
manage the visit separately in Appointments.

Back up the database first. This additive change adds nullable Invoice fields
nextAppointmentJson and nextAppointmentId; historical invoices are unchanged.
Restart Moqui after entity/service/template changes and load the versioned browser
assets. If schema auto-addition is disabled, apply equivalent DDL using the entity
field definitions before starting. Preserve columns and booking history on rollback.

The billing follow-up acceptance scenario covers date notes, available-slot booking,
existing appointment reuse, invalid/cross-clinic and permission rejection, atomic
rollback, replay, draft issue, retained bill/payment form values and mobile layout.
Fixtures use captured temporary clinics and are removed by their exact identifiers.
