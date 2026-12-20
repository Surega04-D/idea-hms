# Date-only follow-ups and billing navigation

## Reproduced problem

Saving a bill with a next-appointment date and no time saved invoice metadata,
but the Appointments page read only booked Appointment records. Selecting the
saved date therefore showed no patient. The regression scenario failed because
no appointment row existed for the generated date-only follow-up patient.

## Result

Appointments now includes date-only follow-ups with Time not set, an optional
assigned dentist and the saved note. It applies the date, dentist and status
filters. Existing saved notes appear without database backfill or a second bill.
The patient appointment history also includes these notes. A date note does not
reserve a time or expose check-in/consultation actions.

Set time uses normal booking validation and permissions. The booking and invoice
link update commit in one transaction. Repeated bills with the same patient/date
show one follow-up and link to one booking. A real active appointment on that date
suppresses a duplicate note. Stale/already-booked notes reject rather than creating
a second visit. Request-key replay is safe. Financial fields are unchanged.

Appointment View receives only patient/date/dentist/note/status and an opaque
follow-up identifier; it does not receive invoices, totals, balances or receipts.
Appointment Manage can set the time without gaining Billing access. All reads and
writes retain authenticated clinic scoping and the clinic write lock.

The full-page bill detail now has Back to invoices beside Open account and Print
bill at the top. The Billing navigation link toggles its submenu while on a billing
page, preserves the current page/form, and reports aria-expanded accurately. When
entering Billing from another module it still opens Invoices first.

No entity/schema migration or user-data rewrite is required. Back up and preserve
the database, restart Moqui for the service/template changes, and refresh the
versioned assets. Regression coverage includes the original missing row, booking
conversion, duplicate notes, clinic/permission boundaries, top return navigation
and submenu collapse/expand.
