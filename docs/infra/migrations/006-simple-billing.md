# Simple full-page billing and two billing destinations

[Migration 008](008-split-payments-unified-accounts.md) further simplifies the account view, adds split payments and saves draft payment plans.

This revision replaces the default multi-step bill workflow from migration 005.
Keep the database volume and private configuration. Back up before upgrading,
restart Moqui to load the service and template changes, and reload the browser.
No new schema is needed beyond migrations 004 and 005. Existing drafts, issued
invoices, receipts, charges, allocations and cancellation history remain usable.

## Staff workflow

**Billing** opens **Invoices**. Its dropdown contains only **Invoices**, then
**Accounts**. Payments and receipts are part of the patient's Accounts workspace;
old standalone payment URLs lead to Accounts.

1. Choose **Create bill**. It opens a full page with patient, items and payment.
2. Select the patient and treatments/medicines. Existing unbilled account charges
   can be selected on the same page, alongside new items. Current catalogue prices
   remain authoritative; saved account charges retain their agreed snapshots.
3. Enter the amount received now, or leave it empty for an unpaid bill. Available
   advance can be applied using the visible checkbox. Review the on-page total and
   remaining balance, then choose **Save bill** once.

Save bill issues the invoice and records its optional payment in one transaction.
A partial payment leaves a balance; excess receipt money becomes patient advance.
There is no required draft-review-issue-payment sequence. **Save draft bill** stays
available for intentional later review and does not record payment. Existing
historical drafts can still be reviewed and issued through their invoice view.

The completed bill is a full-page detail view with printing and an account link.
Further payments and receipt history remain in the patient's account. Adding
unbilled charges separately is optional, rather than required before creating a bill.

## Safety and continuity

The new `invoice.checkout` action requires Billing Manage access, authenticated
clinic scope and the existing clinic write lock. It validates patient and charge
ownership, price snapshots, combined item count, decimal amounts, payment method
and available credit. A failure rolls back invoice, receipt, charge reservations,
allocations and sequence changes together. Replays share the existing request-key
ledger, preventing duplicate invoices and receipts. Concurrent charge reservations
continue to reject double invoicing.

The full-page editor keeps entered fields in memory during routine state refreshes.
Leaving and returning to the editor preserves that draft in the same session.
Reloading a dirty form shows the browser's unsaved-work prompt. Draft form data is
cleared on sign-out, session expiry, workspace change or loss of Billing Manage
access; it is not written into browser persistent storage. Cancel discards the form.

## Sidebar

The outlined **Menu** control shows or fully hides the desktop sidebar and returns
its width to the workspace. It no longer shrinks labels into an icon rail. Hidden
navigation is inert and excluded from the accessibility tree. The preference
persists using the existing local preference key. Mobile retains its dismissible
navigation panel with Escape and outside-click dismissal. Reduced-motion CSS
continues to disable transitions.

## Verification

Run `npm run check` and `npm test`. The simple-billing acceptance scenario checks
navigation order, full-page creation, sidebar persistence, partial/full/unpaid
bills, advances, overpayment, print output, read-only restrictions, tenant scoping,
transaction rollback and concurrent idempotent checkout. Existing catalogue,
account, clinical workflow and module-permission tests cover the retained flows.
UI screenshots and generated print PDFs remain in ignored `output/qa`.
