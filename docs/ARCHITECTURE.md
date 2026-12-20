# Architecture and source mapping

## Repository structure

```text
component/
  idea-hms-saas/          Tenant provisioning, workspace IDs, platform metadata and access lifecycle
  idea-hms-base/          Clinic membership, access, audit, request idempotency, service orchestration
  idea-hms-app/           Custom Moqui screen, FreeMarker shell, CSS, JavaScript, diamond/font assets
  idea-hms-patients/      Patient identity and demographics
  idea-hms-appointments/  Doctor schedules, bookings and appointment lifecycle
  idea-hms-clinical/      Visits, consultation records and append-only amendments
  idea-hms-billing/       Bills, lines, receipts, allocations and refunds
docs/infra/              Container build, Moqui config, nginx headers and edge controls
scripts/                 Start, stop, backup, configuration and source guards
tests/                   Real browser and API acceptance checks
docs/infra/ci/           Source guards and isolated runtime workflow template
```

This follows Zenith's `component/<module>/{entity,service,screen,data,template}` layout and XML/Groovy/FreeMarker implementation pattern. Orchestration is concentrated in ClinicServices.xml so cross-domain transactions remain easy to review in this small initial version.

## Request and security path

Browser → nginx on loopback :4180 → internal Moqui :8080 → PostgreSQL on the private Compose network. Only nginx publishes a host port. Static assets and fonts are self-hosted. The app runs as UID 10001 with dropped Linux capabilities; the database is a separate named volume.

The root screen has an anonymous sign-in shell. Its `session`, `login`, `logout`, `state` and `action` transitions form the web interface. Mutations are POST-only and use Moqui session-token validation. Every data service is internal-only (`allow-remote=false`). Remote framework API/admin/proxy paths are denied by nginx.

Access comes from the authenticated user's active Membership. The client cannot choose the clinic or role. Every query scopes organizationPartyId explicitly. Entity authorization is bypassed only inside these guarded orchestration queries; authentication, membership, role and record ownership are enforced there before any domain operation. Clinical and financial payloads are separately projected by role.

All mutations acquire the clinic row with SELECT FOR UPDATE in the same database transaction. This intentionally favors correctness over parallel write throughput for a small clinic. Appointment clash checks, billing number assignment, advance consumption and idempotency therefore serialize across workers. Mutations and read access produce audit events containing identifiers and action names, without clinical note contents.

## CARE workflow mapping

| CARE concept | idea HMS implementation |
|---|---|
| Patient | Patient, stable MRN and demographics |
| TokenBooking / scheduling | Appointment + DoctorSchedule |
| Outpatient Encounter | Visit, displayed as consultation |
| Questionnaire-based clinical resources | Short visit form + completed history + amendments |
| Account | Persistent patient ledger computed across invoices/receipts/refunds |
| Charge items / invoice | Draft Invoice + InvoiceLine; immutable issued values |
| Payment reconciliation | Receipt + Allocation |
| Account advance / dues | Unallocated received funds / unpaid issued bill amounts |

These preserve the selected business workflow, not CARE's entire schema or source implementation. No existing CARE data migration is included. The narrower ledger excludes drafts from dues and derives payment status from actual allocations, avoiding ambiguous manual "balanced" states.

## Billing invariants

- Bill total = sum of line quantities × prices, rounded per line to two decimals.
- Issued bill due = total − active allocations.
- Patient due = sum of active issued bill dues.
- Advance = receipts − refunds − active allocations across the patient's bills.
- A payment can target one issued bill; excess remains as advance.
- Advance application must fit both available advance and bill due.
- Refund must fit available advance. Bill cancellation retains the invoice and reverses its allocations without deleting their history.
- Permanent bill numbers are allocated only at issuance; no issued amount/line editing API exists.
- A request key is scoped to clinic, user, action and payload digest. Changed reuse is rejected. Password values are excluded from this digest; password hashing belongs only to the native authentication service.

Runtime data, settings, logs, credentials, test artifacts and backups are excluded from Git. The other projects in C:/Projects are independent of this repository.

## Tenant registration and platform roles

The new idea-hms-saas component follows Zenith's workspace canonicalization and atomic organization/owner provisioning structure. Clinic identity, owner membership and tenant metadata are committed together. PlatformAdmin is a separate server-established mapping; it is never selected by signup payloads. Every clinic request still obtains its organization from authenticated Membership, with a tenant-status gate. See [Tenant accounts](TENANTS.md) and [Upgrade notes](infra/migrations/002-tenant-accounts.md).
