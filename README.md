# Idea HMS

A focused clinic management system by **Ideastone Technologies**. Patients, appointments, clinical history, invoices, payments, advances and dues in one workspace.

Uranian blue **#AFDBF5**, a faceted diamond identity, Manrope branding and IBM Plex Sans interface typography, and the familiar CARE layout: sidebar, clinic header, patient workspace, tabs, tables and side drawers.

![Idea HMS sign-in](docs/screenshots/sign-in.png)

## Run on this computer

Open **Start-IdeaHMS.cmd**, then visit **http://localhost:4180**. Docker Desktop must be running. The first start builds the application and initializes PostgreSQL.

- SaaS administrator username: `owner`.
- Your generated password is in **.local/credentials.txt**. It is unique to this installation and excluded from Git.
- Local settings: `.env`. Preserve this file with your backups; changing its initial owner password does not reset an existing account.
- Stop: `powershell -File scripts/Stop-IdeaHms.ps1`.
- Back up: `powershell -File scripts/Backup-IdeaHms.ps1`.

On another computer: clone, run `python scripts/init_env.py`, `python scripts/prepare_runtime.py`, then `docker compose up -d --build`. The scripts verify and load the clean Moqui runtime published by the Zenith project; a first download is about 157 MB.

## First setup

1. Choose **Create account** on the sign-in page to register a tenant clinic and its owner. Sign in using the new owner email and password. In **Clinic settings**, complete the clinic details.
2. Add your doctor and reception/cashier accounts. Give each person their own credentials.
3. Add doctor working hours for each weekday and choose appointment slot length.
4. Register a patient, book an appointment and begin using the clinic workflow.

The original `owner` account opens SaaS administration to manage tenant clinics. Its **Internal workspace** preserves the original clinic and records. See [Tenant accounts](docs/TENANTS.md).

**Daily flow:** Patients → Book appointment → Check in → Start visit → Complete clinical notes → Create bill → Review & issue → Collect payment.

The patient workspace always brings appointments, clinical history and billing together, with access controlled by the staff role.

## Stack and provenance

Like `zenith-erp`: **Moqui 4 / Java / Groovy**, XML entities and services, FreeMarker screens, PostgreSQL, Docker and nginx, component-based source, source guards, a CI template and explicit clinic isolation. Seven focused `idea-hms-*` components replace the ERP module catalogue.

CARE supplies the workflow and UI reference. This is an **independent Moqui implementation of the selected CARE workflows**, rather than a copy of the complete Django application. It has its own database and login accounts; it does not share CARE or Zenith patient/customer data. Existing installations are unchanged.

The clinic UI is deliberately a single custom Moqui web surface. It does not expose Zenith's `/apps` and `/qapps` administrative shells. Search uses PostgreSQL; OpenSearch is unnecessary for this scope.

## Documentation

- [Tenant signup and SaaS administration](docs/TENANTS.md)
- [Clinic workflow guide](docs/WORKFLOWS.md)
- [Architecture and CARE/Zenith mapping](docs/ARCHITECTURE.md)
- [Security and production setup](SECURITY.md)
- [Verification and limits](docs/VERIFICATION.md)
- [Branding](docs/BRANDING.md)

## Verification

`npm ci` installs development test tools only. Runtime has no Node dependency.

```text
npm run check
npm test
```

The browser/API suite creates a separate throwaway clinic, verifies appointments, clinical records, partial payments, advances, refunds, idempotency, CSRF, role restrictions and clinic isolation, then removes its captured test records. Chrome, Docker and the running local app are required. Local test traces/screenshots are ignored because they may contain record contents.

This is version **0.2.0**. See SECURITY.md and docs/VERIFICATION.md before putting real clinic data into a deployed installation.

Original code © Ideastone Technologies. Third-party notices: [LICENSES](LICENSES/).

The GitHub Actions template is in [docs/infra/ci/verify.yml](docs/infra/ci/verify.yml). Activation requires GitHub workflow permission; see [CI setup](docs/infra/ci/README.md).
