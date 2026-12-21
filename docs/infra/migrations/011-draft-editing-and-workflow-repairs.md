# Draft editing and workflow repairs

This upgrade adds draft-bill editing, explicit working-day moves/removal, unfinished-bill recovery, stable background refresh, clinic-calendar ages and current invoice follow-up status. Issued invoices remain immutable. Removing availability does not cancel existing appointments.

## Schema

`Invoice.draftVersion` is a numeric revision counter used to reject stale draft edits. It changes no money or historical invoice values. Existing rows without a revision are interpreted as revision 1.

For a deployed database, back up the installation and apply this additive migration before starting the upgraded application:

```sql
ALTER TABLE invoice ADD COLUMN IF NOT EXISTS draft_version NUMERIC(20,0);
UPDATE invoice SET draft_version = 1 WHERE draft_version IS NULL;
```

The local development stack adds missing columns at startup. No existing patient, receipt, allocation or issued-line data is rewritten by this upgrade.

## Behavior

- Edit availability sends the original doctor/day key. Moving to an occupied destination is rejected rather than replacing its hours. Removing a working day stops new bookings while retaining booked appointments and history.
- Create bill offers Resume or Discard when there are unfinished entries. Pending entries remain in memory only, without persisting patient data in browser storage.
- Background reads refresh permissions and account totals without rebuilding an active bill editor. Revoked billing management still removes the editor.
- Edit draft reopens the full-page form. Saving changes keeps the same draft and records no payment. Save and issue updates the draft and collects its planned split payment in one locked transaction.
- Existing draft catalogue lines retain their original description/unit/rate snapshot, including archived items. Explicitly selecting a different catalogue item loads a fresh quote. Changes to quantities and bill-specific rates are validated on the server.
- Draft edits require the current revision. Issued/cancelled bills reject edits. Charge reservations are released/reassigned transactionally when items or patients change.
- Existing appointment links can be retained, replaced or removed from the draft. Editing a bill does not automatically cancel an already-booked appointment; manage that booking in Appointments.
- Billing-only readers receive current date/time/dentist/status for their invoice's linked appointment, without receiving the wider appointment list.
