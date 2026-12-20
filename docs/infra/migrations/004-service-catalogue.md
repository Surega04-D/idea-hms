# Treatments and medicines with fixed prices

[Migration 007](007-bill-rate-overrides.md) adds authorized per-bill rate editing;
saved catalogue rates remain the defaults and existing invoice snapshots remain unchanged.

Back up the database and retain the existing volume and `.env`. Restart Moqui
after this upgrade. With `startup-add-missing="true"`, it creates the
`service_definition` table and its clinic/name unique index, and adds the nullable
`invoice_line.service_id`, `invoice_line.catalogue_type` and `invoice_line.unit` columns.
The catalogue uses `service_definition.catalogue_type` to separate treatments and
medicines; old entries with a null type remain treatments. No existing invoices or patient records are
rewritten. Existing manual bill items continue to work.

For deployments with automatic schema additions disabled, apply the equivalent
additive schema migration using the definitions in
`component/idea-hms-billing/entity/BillingEntities.xml` before restarting. Reload
the browser to obtain the versioned catalogue assets.

## Use the catalogue

1. Open **Treatments → Add treatment** or **Medicines → Add medicine** from the
   sidebar. These are separate modules, outside Clinic settings.
2. Enter the treatment/service name, billing unit (for example tooth, sitting, visit or pcs), optional description and fixed INR rate per unit. The Unit dropdown includes common dental, clinic and consumable units, plus units already saved in the catalogue. Leave it
   Active to make it available for billing.
3. In **Create bill**, choose the saved treatment or medicine from each item's
   **Treatment / medicine** selector. Its name, unit and fixed rate fill automatically. Set the quantity and add
   other services as needed. **Custom item** retains one-off manual charges.
4. Review the total and enter any payment, then choose **Save bill** to issue the
   bill and record payment together. **Save draft bill** remains optional for later
   review. Partial payments leave the remainder on the patient's account. See
   [migration 006](006-simple-billing.md) for the final single-page workflow.

Owners have full access to both catalogues. In **Clinic settings → Your team →
Edit access**, they can grant separate **Treatments** and **Medicines** View or
Manage permissions. Manage includes View; catalogue-only staff receive no patient,
clinical or billing data. Billing users can select active entries when creating
bills, but need the relevant Manage permission to change catalogue entries.
Other staff do not receive either catalogue. Case-insensitive duplicate names within one
clinic are rejected; the same name can exist independently in another clinic.

Each bill stores its own service name, billing unit, unit price and amount. Changing the
catalogue affects future bills only, including when an earlier draft is issued
after a catalogue change. Archived services remain in historical bills but cannot
be added to new drafts. A stale submitted price is rejected rather than silently
changing the total the user reviewed. Close and reopen the draft form to refresh
its service prices.

The initial catalogue is empty. Enter the clinic's actual rates; this upgrade does
not seed sample prices. Medicines stores names, optional strength/details, units and prices. It does not
track stock, batches, expiry or dispensing. This is a fixed INR price catalogue, without new tax,
insurance or package-pricing rules.

For example only: a treatment master entry **Root canal | tooth | ₹10,000**
becomes **2 teeth × ₹10,000 = ₹20,000** on a bill when quantity is 2. This follows
the item-master pattern of **Tea cup | pcs | ₹30**, using treatment/service units
for clinical work. Enter the clinic's actual rates rather than these examples.

## Care workflow reference

- [Charge item definitions and base pricing](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/settings/chargeItemDefinitions/ChargeItemDefinitionForm.tsx)
- [Select predefined charge items and quantities](https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/billing/account/components/QuickAddChargeItemsSheet.tsx)
- [Apply a definition using saved title and price components](https://github.com/amalnathkp13-boop/care/blob/develop/care/emr/resources/charge_item/apply_charge_item_definition.py)

Run `npm run check` and `npm test`. The catalogue acceptance scenario creates two
temporary clinics, checks UI selection and amounts, role/clinic restrictions,
price snapshots, partial payments, medicine billing, separate catalogue grants, archival and reactivation, then removes only
its captured fixture records. Screenshots remain in ignored `output/qa`.

To roll back, restore the prior application code and leave the unused additive
schema in place. Existing invoice snapshots remain readable by the old code.
