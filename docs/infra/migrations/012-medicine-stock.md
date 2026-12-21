# Medicine batches and stock

## Upgrade

Back up the installation, pause medicine billing, apply [012-medicine-stock.sql](012-medicine-stock.sql), then restart Moqui and refresh the versioned app asset. The local development stack creates the two new tables at startup. The SQL matches the generated PostgreSQL column types and indexes and is additive/idempotent.

Existing medicine names, rates, invoices, payments and balances are preserved. Existing medicine stock starts unknown/zero: enter the actual physical count and each batch's number and expiry using Medicines → Add stock before issuing new medicine bills. No historical sales are deducted retrospectively. Cancelling a pre-upgrade invoice with no stock movements invents no inventory.

## Rules

- Creating a medicine accepts opening stock in its billing unit. Positive opening stock requires a batch number and full expiry date. Zero stock can be saved without a batch.
- Add stock creates another batch or adds to the same normalized batch number with the same expiry/unit. The opening balance records the first quantity entered for that batch; later additions do not rewrite it.
- Medicine units are fixed once any stock history exists. Use a separate medicine for another unit; no automatic tablet/strip conversion is assumed.
- Draft creation/edit/cancellation does not reserve or move medicine stock. All three issue paths (Save bill, Issue bill, Save & issue draft) deduct eligible stock atomically with the bill, payments, account charges, number and optional next appointment.
- Valid batches are consumed by earliest expiry, then creation time and batch ID. A line can span batches; duplicate medicine lines share the remaining stock. There is no negative stock or overselling across concurrent requests.
- Expiry is the last usable clinic calendar date (Asia/Kolkata). Earlier dates are excluded. Expired stock can be recorded for an accurate physical count and is shown separately; the batch view flags dates within 30 days.
- Cancelling an issued invoice returns its exact issue quantities to the original batches once, even if a medicine is subsequently archived or its batch expired. Returned expired quantities stay unavailable for sale. Payment reversals remain the existing account workflow.
- Opening/add/issue/return movements are retained. An issue movement has at most one reversal. Request-key replay never repeats stock changes. Batch numbers, expiry and units are not editable after receipt.
- Medicines Manage controls adding stock; Medicines View controls batch balances. Billing staff receive available quantities and their invoice batch details without gaining catalogue stock-management permission. Custom bill items have no catalogue stock identity and do not move medicine inventory.

## Rollback

Retain both tables and the movement history. Before first use, the code can be rolled back without dropping the tables. After stock-backed billing starts, pause medicine billing before rolling back and reconcile any subsequent invoices; old code does not maintain these balances. Do not discard the stock ledger or infer opening counts from historical invoices.

## Verification

The targeted browser/API tests cover opening stock, adding/replenishing batches, FEFO across multiple batches, drafts and all issue paths, original-batch restoration, cancelled/replayed/concurrent requests, expiry before issue and after return, negative/over-precision inputs, immutable units, batch expiry consistency, atomic invoice/payment/appointment/number rollback, clinic/permission boundaries and pre-upgrade invoices. Generated clinic fixtures are removed by their captured identifiers. Screenshots and runtime output stay ignored.

Local validation: `npm run check` passed and the complete `npm test` run passed all 32 tests in 10.1 minutes, with no skips or flaky tests. Migration SQL created both tables/indexes twice in a disposable schema and the enclosing transaction was rolled back.
