# Editable bill rates

[Migration 008](008-split-payments-unified-accounts.md) further simplifies the account view, adds split payments and saves draft payment plans.

Billing Manage users, including clinic owners and authorized billing staff, can
change **Rate (₹)** when adding a treatment or medicine to a bill or an unbilled
account charge. The usual catalogue rate still fills automatically. Names and
units stay tied to the selected catalogue item. Editing the rate changes only
that bill/charge; changing the master price remains a separate catalogue action.

The browser sends the reviewed catalogue rate alongside the chosen charge rate.
The service validates that quote against the current master and validates the
chosen amount with the existing decimal/range rules. A stale catalogue quote is
rejected for review. Existing clients without a catalogue quote retain the prior
fixed-price request contract. Billing View users cannot create or alter bills.

Both ChargeItem and InvoiceLine gain a nullable `catalogueUnitPrice` currency field,
so a saved item retains its usual rate and actual charged rate. Account charges
carry both snapshots into invoices, independent of later master changes. Existing
bills and charges are not rewritten and can keep a null original-rate field.

Back up the database, preserve its volume and configuration, restart Moqui for the
additive field definitions and service changes, then reload the versioned assets.
When automatic schema addition is disabled, apply equivalent additive DDL from
BillingEntities.xml first. Rollback can retain the unused additive columns.

Verification includes editing a ₹20,000 catalogue rate to ₹15,000 on a bill,
recording ₹10,000 payment and checking ₹5,000 due, with the master still ₹20,000.
Invalid/stale quotes and read-only attempts are rejected. Catalogue and patient
account acceptance checks cover legacy fixed-price requests and historical totals.
