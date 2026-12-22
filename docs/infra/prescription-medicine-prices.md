# Prescription medicines without selling prices

## Reproduction

In a clinic with in-house pharmacy enabled, enter a medicine name and keep the default tablet unit. Leaving Rate per unit empty prevents Save: the browser form is invalid because the rate is required. The medicine API also requires a valid amount. Prescription-only clinics previously submitted a hidden zero for newly created medicines.

## Change

Medicine names can be saved for prescriptions without a selling price, in either pharmacy mode. The existing nullable price column now retains unknown prices as null, distinct from an explicit zero/free price. No schema migration is needed. Existing zero prices are not reclassified because zero may intentionally mean free. Omitting the price when editing preserves its saved value; explicitly clearing a visible price makes it unknown. Prescription-only medicine forms omit price and stock fields entirely.

The pharmacy catalogue and bill selector label unknown prices as Price not set. Selecting or supplying an unpriced medicine leaves the bill rate empty instead of treating it as free. Bill and charge validation requires an explicit selling price before that medicine can be charged. Bill-specific rates do not modify the medicine catalogue. Stale quotes are rejected when the saved price changes; existing bill snapshots keep their original rates.

Prescription quantity and instructions remain separate from prices. For example, a saved medicine name can be selected with quantity three without adding a medicine charge for an outside pharmacy. Stock batch, expiry, supply quantity and cancellation rules are unchanged.

## Verification

The new browser/API regressions cover the original form block, omitted/blank/zero and invalid prices, edits preserving an omitted price, external prescriptions with quantity three and no stock or charge, explicit billing prices for clinic supply, stock deduction and cancellation restoration, and stale-price quotes. Test data stays in generated clinics and cleanup uses their captured identifiers. Relevant catalogue, stock and clinical workflow regressions are included in PR validation evidence.

Restart the Moqui app after deploying the service/template changes. No dependency or pharmacy-setting change is required.
