# Billing accounts, unbilled charges and statements

Billing contains **Invoices** then **Accounts**, with payments inside the patient
account. Each registered patient has one running account derived from the existing
ledger. Existing invoices and receipts remain visible without copying or reissuing.
See [migration 006](006-simple-billing.md) for single-page billing and
[migration 008](008-split-payments-unified-accounts.md) for split payments and drafts.

## Upgrade

Back up the database and retain its volume and `.env`. Restart Moqui after upgrading.
Automatic additive schema updates create `charge_item` from `idea.hms.ChargeItem`
and add nullable `invoice_line.charge_id`. If automatic schema additions are disabled,
apply equivalent additive DDL from `BillingEntities.xml` first. Reload the browser
for versioned assets. No patient, existing invoice or payment is copied or removed.

## Staff workflow

1. Open **Billing → Accounts → Open account** for the patient.
2. Choose **Create bill**, select saved treatments/medicines or custom items, set
   quantities and review rates. Any existing unbilled items can be included here.
3. Enter payment, optionally split across methods, and choose **Save bill**. A smaller
   amount leaves a due balance; excess remains as advance. Save draft is optional.
4. Return to the same account for bills, item descriptions, paid/due amounts,
   advances and Payments & receipts. Collect later payments against issued bills.

There are no separate Charges, Invoices or Payments tabs inside the account. Saved
unbilled charges remain supported by the API and do not establish patient dues.
Only issued invoices establish dues. Available advance remains separate until it
is allocated to an invoice. Refunds are explicit records; owner-only actions remain
invoice cancellation and advance refunds.

Catalogue names, units and prices are snapshotted on saved charges and invoice
lines. Later catalogue changes do not rewrite these records. Cancelling an invoice
preserves its number, lines and receipts; active allocations return to patient
advance, and only its linked charges return to the unbilled list. Cancelling an
unbilled charge retains the record and reason. All writes retain the authenticated
clinic scope, clinic lock, decimal arithmetic and request replay protection.

## CARE reference and deliberate differences

See [CARE billing research](../care-billing-reference.md). Idea HMS uses one running
patient account instead of hospital account periods, issued-only dues, explicit
allocations, and the simplified two-link billing menu requested for this clinic.
CARE's aggregate also includes draft invoice gross and subtracts account payments.
Beds, transfers, hospital account closure and reports are outside this adaptation.

Validation: `npm run check` and `npm test`. The account acceptance scenario uses
captured temporary clinics and checks legacy bills, saved charges, subset invoicing,
price snapshots, partial payments, advances, cancellation, concurrent duplicate
prevention, replay, clinic isolation and read-only access. Screenshots remain in
ignored `output/qa`.

Rollback: restore previous application code while retaining additive schema and
backups. Older code reads invoices and receipts, but needs this version or later to
display uninvoiced account charges. Do not drop their table.
