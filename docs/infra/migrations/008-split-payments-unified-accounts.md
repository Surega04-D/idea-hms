# Split payments, working drafts and one patient account page

Billing continues to contain only Invoices then Accounts. Each account now shows
its bills, treatment/item descriptions, paid amount, pending balance, advances and
payment/receipt history on one page. There are no separate Charges, Invoices or
Payments tabs inside the account. Existing saved/unbilled items are preserved and
can be included inside the Create bill item panel. Existing charge URLs still open
the unified account; no financial history is removed.

## Save or finish a bill

Create bill stays a full-page form with editable per-bill rates. Choose **Split
payment** to add Cash, UPI, Card or Bank transfer rows, each with its own amount and
optional reference. The summary adds all methods and subtracts applied advance.
Save bill issues the invoice and records the payment rows atomically. A smaller
sum leaves a balance; excess stays as patient advance. At most ten methods are
accepted. Later Collect payment and Record advance use the same split editor.

**Save draft bill** now accepts entered payment amounts. It saves those methods as
a planned payment, without recording a receipt or increasing dues. The draft view
shows the planned methods and explicitly says that no money is recorded yet.
Issuing the draft records its plan once, applies selected available credit and
updates the account. An unpaid draft has no payment plan. Cancelling a draft never
records its plan. Intentional draft saving remains separate from the primary
single-save issued bill flow.

## Receipts and data safety

Each method has its own receipt and allocation record. A shared paymentGroupId
connects the transaction, so the account and printable receipt show one combined
payment with every method, reference and amount. Single-method and historical
receipts remain readable. References and GST details remain in receipt output.

The service validates the entire method list before writing. Invalid amounts,
methods, oversized lists or references roll back the transaction. Both checkout
and later payment use the authenticated clinic lock and existing Billing Manage
permission. Existing request-key replay protection prevents duplicate groups.

Back up the database and retain its volume/configuration. Additive schema changes
add Invoice.draftPaymentsJson, Invoice.draftUseAdvance and Receipt.paymentGroupId.
Restart Moqui and reload the versioned assets. When automatic schema additions are
disabled, apply equivalent DDL from BillingEntities.xml first. Existing receipts
and invoices are not rewritten. Retain these columns on application rollback.

Verification: save a ₹12,000 bill draft with ₹5,000 Cash and ₹3,000 UPI; verify zero
receipts/due before issuing, then ₹8,000 paid and ₹4,000 due. Pay the remainder
with ₹1,000 Cash plus ₹3,000 Card and verify the combined receipt and zero balance.
Tests also check invalid split rollback, cross-clinic denial, retry safety, split
advances, rate overrides, legacy flows and desktop/mobile account layouts.
