# Verification and release limits

## Local acceptance

The browser/API acceptance suite passed against real Moqui and PostgreSQL, with Chrome in headless mode. Fixtures use a separate generated clinic and fictional patient identity; its captured user and domain records are removed afterward.

The suite verifies:

- UI sign-in, registration, generated patient ID, booking and check-in.
- Schedule-constrained booking and refusal of a duplicate occupied slot.
- Assigned-doctor consultation, completed-record locking and amendments.
- Reception clinical-data redaction and doctor financial-data redaction.
- Draft exclusion from dues, server bill totals, issue and permanent number.
- ₹1,000 bill → ₹600 receipt → ₹400 due → additional receipt and advance.
- Duplicate and changed-key reuse protection; negative/over-precision amount rejection.
- Advance application, insufficient-credit rejection, bill cancellation and bounded refunds.
- Clinic-isolated listing plus foreign-ID rejection for patient, appointment, visit, invoice, receipt and staff actions.
- CSRF denial, unauthenticated access denial and blocked framework endpoints.
- Patient history and invoice content in the UI; printable bill, mobile navigation and page width.
- Immediate loss of access for disabled staff, and native password change/new-password sign-in.

The suite also sends simultaneous identical payment requests; both return the same receipt, without duplicate money entries. It passed again against a second freshly initialized PostgreSQL installation, including automatic owner provisioning, generated schema, mobile navigation and PDF printing.

Source checks parse all application XML and verify internal-only services, POST/CSRF mutation declarations, security headers and local-secret exclusions. The JS modules are syntax checked. The dependency/runtime preparer verifies the pinned clean Moqui framework binary.

Screenshots, invoice PDF, test results and failure traces remain in ignored output/ and test-results/ directories. They are not committed because future runs could contain sensitive records.

## Reproduce

Start Docker Desktop and the application. Run `npm ci`, `npm run check` and `npm test`. Chrome is required. If the owner's password has been changed, set IDEA_TEST_OWNER_PASSWORD in the test process environment to the current owner password; never commit it.

The suite uses the configured local instance and creates an isolated verification clinic. For another local Compose project, set IDEA_TEST_URL and IDEA_TEST_PROJECT together. Never point these tests at a real hosted clinic.

Restart the app after XML service/entity/config/template changes, then run `python scripts/wait_ready.py` before testing. New tables are created at startup; later deployed schema changes require versioned migrations.

## Scope and limits

This is a functional **v0.2.0 clinic application**, with an independent database and selected CARE business workflows implemented on Zenith's Moqui stack. It is not the complete CARE backend, a data migration, a clinical decision-support system or a completed public production deployment.

The initial billing UI covers basic INR bills, receipts, outstanding balances and advances; no tax/insurance engine or bank/payment-gateway integration. Clinical history covers consultation text, vitals, allergies, diagnosis, treatment and follow-up; no file attachments, lab or pharmacy stock module. A consultation starts from a booked appointment.

Read SECURITY.md for deployment, account recovery, encryption, backups and scaling limits. The CI workflow is supplied as a template in docs/infra/ci. GitHub rejected its activation because the publishing OAuth token lacks workflow scope. Local checks passed; no GitHub Actions run is claimed.

## v0.2.0 sign-in, tenancy and navigation acceptance

A separate browser/API suite verifies clinic self-registration, live workspace availability and reserved IDs, signup CSRF and replay protection, separate owners/counters, forged-role rejection, cross-tenant patient access denial, platform-only workspace switching, suspension/reactivation with existing sessions, and the SaaS metadata view. It also checks Manrope rendering, interactive/reduced-motion animation behavior, desktop sidebar collapse/persistence/navigation, logo bounds and mobile close/Escape behavior. Fixtures are created with captured generated clinic/user identifiers and removed after the run.

A clean installation was also checked with 12 simultaneous first-load session requests. Initial owner/platform provisioning is serialized before database work so cold requests do not exhaust the connection pool; workspace uniqueness still uses a durable database lock. Fresh signup, owner scoping and metadata-only platform access passed afterward.

## Medicine stock acceptance

`tests/medicine-stock.spec.cjs` verifies opening stock and later batch receipts through Medicines, visible availability, invoice batch details, FEFO across batches, unchanged stock on drafts, all three issue paths and cancellation restoration. API cases cover concurrent overselling/returns, request replay, duplicate lines, expired stock, expired returns, invalid quantities, batch expiry consistency, immutable units, stock-management permissions, clinic isolation and pre-stock historical bills. A rejected stock issue leaves invoice numbers, bills, receipts and next appointments unchanged.

The existing catalogue scenario now enters a real opening batch before issuing a medicine bill and verifies that stocked units cannot change. Both suites clean the added stock tables using their captured clinic identifiers. Migration 012 was also exercised twice in a disposable schema and rolled back without touching clinic data. Test images/results remain ignored.
