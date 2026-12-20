# CARE billing workflow reference

Source: `amalnathkp13-boop/care`, `develop`, inspected 2026-12-20. Relevant code excerpts were verified through the GitHub connector; links follow the branch and may change. This is source research, not a CARE browser acceptance test.

## Navigation and account creation

- Billing expands to **Accounts**, **Invoices**, and **Payments**, each with a separate facility route. [Navigation source](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/components/ui/sidebar/facility/facility-nav.tsx#L115-L135).
- Account creation is patient-bound. The list mounts the creation sheet when a patient context exists; the sheet requires a name, defaults to active/open, submits the patient and a service start timestamp, and can associate a primary encounter. [Account list](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/billing/account/AccountList.tsx#L192-L214), [sheet schema and defaults](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/billing/account/AccountSheet.tsx#L63-L143), [submission](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/billing/account/AccountSheet.tsx#L209-L234).
- CARE supports account periods/history. Its API rejects a second account that is both active and open for the same patient/facility, rather than enforcing exactly one account forever. A default-account helper reuses that active/open account or creates one with the patient's name and date. [Uniqueness rule](https://github.com/amalnathkp13-boop/care/blob/develop/care/emr/api/viewsets/account.py#L88-L108), [default helper](https://github.com/amalnathkp13-boop/care/blob/develop/care/emr/resources/account/default_account.py).
- The account workspace contains Invoices, Charge Items, Payments, Reports, and Bed Charge Items. Its actions include Create Invoice, Add Credit Payment, Settle/Close, credit notes, and transfers. [Account workspace](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/billing/account/AccountShow.tsx#L334-L491).

## Charges, invoices, and money are separate

| CARE value     | Source meaning                                                                      |
| -------------- | ----------------------------------------------------------------------------------- |
| Total billable | Sum of charge items whose status is `billable`, independently of invoices           |
| Billed gross   | Sum of invoice gross excluding cancelled/entered-in-error invoices                  |
| Total paid     | Active, complete payment amounts minus active, complete credit-note amounts         |
| Amount due     | Billed gross minus total paid; positive means patient owes, negative means overpaid |

These values come from [account recalculation](https://github.com/amalnathkp13-boop/care/blob/develop/care/emr/resources/account/sync_items.py#L29-L79) and are displayed separately in [the account summary](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/billing/account/AccountShow.tsx#L607-L715). Unbilled charges therefore do not themselves increase account Amount Due. CARE's aggregate excludes only cancelled/error statuses, so its draft invoices also contribute gross; an implementation that counts only issued invoices must document that deliberate difference.

Invoice creation loads an account's billable items, allows selecting a subset, and submits their IDs. The API forces initial status to draft, validates ownership, marks selected items billed, attaches them to the invoice, recalculates, and preserves the remainder as billable. [Billable query](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/billing/account/useInvoiceChargeItems.ts#L43-L62), [selection/submission](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/billing/account/CreateInvoice.tsx#L125-L162), [payload](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/billing/account/CreateInvoice.tsx#L280-L287), [backend creation](https://github.com/amalnathkp13-boop/care/blob/develop/care/emr/api/viewsets/invoice.py#L137-L163).

## Advances and partial payments

CARE uses `PaymentReconciliationSheet`, rather than an `AddPaymentDialog` in this checkout. With an invoice, it defaults to payment, sets `target_invoice`, and prefills the outstanding amount. At account level it defaults to advance without a target invoice. Staff may edit the positive payment amount, so an invoice can receive several smaller payments. [Payment defaults](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/billing/PaymentReconciliationSheet.tsx#L416-L453), [amount validation](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/billing/PaymentReconciliationSheet.tsx#L156-L179).

Invoice outstanding is `gross - payments + credit notes`. Invoice totals include only active, complete reconciliations explicitly targeting that invoice. Thus an account advance can lower the account balance while an individual invoice remains due: do not infer invoice settlement from account balance. Partial payment preserves the remaining invoice due; automatic balancing runs only when the refreshed issued invoice outstanding is exactly zero. [Outstanding helper](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/billing/invoice/balance.ts), [invoice payment aggregation](https://github.com/amalnathkp13-boop/care/blob/develop/care/emr/resources/invoice/spec.py#L114-L135), [balancing guard](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/billing/PaymentReconciliationSheet.tsx#L289-L321).

## Cancellation behavior

CARE cancellation runs under an account lock and transaction. It preserves the invoice with a cancelled/error status and restores only charge items belonging to that account and invoice, whose IDs appear on the invoice. Those items become billable again and their `paid_invoice`/`paid_on` fields are cleared. Recalculation then removes the cancelled invoice from account gross. The cancellation action does not delete or cancel payment records. [Cancellation implementation](https://github.com/amalnathkp13-boop/care/blob/develop/care/emr/api/viewsets/invoice.py#L373-L415).

## Focused clinic adaptation

Idea HMS separates unbilled charges, invoice due and available advance while retaining its existing payment allocations and invoice history. The clinic UI now has two billing entry points, Invoices then Accounts, with payments inside Accounts. Its primary Create bill flow saves an issued invoice and any payment together; an intentional draft remains optional. This is a deliberate simplification of CARE, requested for the clinic. It deliberately uses one running account per clinic patient, derived from the existing ledger, rather than CARE's named account periods and hospital account lifecycle. Existing invoices remain visible without copying or reissuing them. Selected unbilled items form an invoice draft; issuing establishes invoice due; smaller payments leave the remainder due. These are implementation decisions for the clinic, not claims of exact CARE parity.

The clinic must preserve organization scoping, decimal arithmetic, permanent invoice numbers, cancellation/refund history, and service authorization as required by its [repository instructions](../../AGENTS.md). CARE's hospital-specific beds, transfers, account lifecycle, and reports are outside this focused adaptation.
