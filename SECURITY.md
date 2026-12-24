# Security and deployment

## Implemented in version 0.2.0

- Native Moqui account authentication and password hashing; SaaS administrator and clinic Owner passwords require 14 characters, a digit and a symbol. Doctor and Reception/Cashier passwords have no strength rule; the clinic Owner chooses them.
- Five failed sign-ins trigger a 15-minute framework lockout; nginx also rate-limits login requests.
- Session ID rotation at sign-in, HttpOnly/SameSite=Strict cookies and session-token CSRF checks for mutations.
- SaaS administrator, clinic Owner, Doctor and Reception/Cashier roles enforced server-side; active membership and tenant status rechecked on requests.
- Atomic tenant signup with unique normalized workspace IDs and owner emails, scoped registration replay handling, native password validation, CSRF and signup rate limits. Public signup always grants clinic Owner, never platform access.
- A password reset by the SaaS administrator ends that login's existing sessions, and login limits are enforced by the server.
- Tenant suspension gates existing sessions. Platform views project account metadata without tenant clinical or financial records.
- Explicit clinic scope and record-ownership checks for reads and mutations, independent of client-provided IDs.
- By default reception receives no consultation note/history payload and doctors receive no financial records. Owners may explicitly grant or remove module access. Restricted clinical and financial data is omitted from responses; read-only grants reject mutations.
- Transactional scheduling and money updates; decimal arithmetic, immutable issued bill amounts, idempotent mutations, and cancellation/refund history.
- A restrictive Content Security Policy, frame denial and local assets/fonts.
- Framework REST/RPC, admin shells, Groovy/WebSocket endpoints and search proxies blocked at the edge.
- An unprivileged application container, dropped application capabilities and a private database network.
- Random installation credentials/settings excluded from Git; no hard-coded shared login password.
- Audit events for mutations and workspace reads, without copying clinical contents into audit fields.

## Local installation

The supplied Compose stack binds only `127.0.0.1:4180`. It is a functional development/acceptance installation. Cookies use HTTP locally; do not expose this port directly to a public network.

The owner password is generated once, in .local/credentials.txt. Preserve .env: it contains the installation's database password and encryption configuration. Changing IDEA_ADMIN_PASSWORD after initialization does not reset the existing owner password.

Use unique staff accounts. Owner can disable staff access immediately. Initial staff passwords are set by the owner and shared privately. Staff can select their name at the bottom of the sidebar to change their own password. A self-service password recovery interface is not included. No MFA/SSO integration is included.

## Before real clinical use

Configure HTTPS at your clinic domain, Secure cookie flags and HSTS at the TLS proxy. Review host/network access, patch levels, session lifetime and backup/restore procedures with the clinic administrator. Do not carry development credentials into a hosted installation.

Protect the PostgreSQL volume and backups with host/disk encryption and restricted access. This version does **not** enable application-level encryption on clinical fields. The Moqui encryption secret is configured for future encrypted fields; it does not itself encrypt the database.

Define retention, access review, off-device backup, restoration testing and audit storage policies for the clinic. Set the real clinic identity, charges and any applicable invoice/tax requirements. The current invoice form supports basic INR clinic bills, without a tax engine or insurance claims.

Completed visits and issued bill amounts are immutable through the application, but database administrators retain direct access. The audit table is an application audit trail, not an external tamper-proof log.

Large data sets currently load through a clinic snapshot; add paginated endpoints before scaling to a large practice. A clinic-level write lock is suitable for the intended small-clinic scope, rather than high-volume hospital traffic.

Report security issues privately to the repository owner. Do not place patient data, credentials, backups, runtime logs or browser traces into public issues or commits.

## Tenant signup

Owner email is the tenant sign-in username. The registration flow follows Zenith's workspace/owner provisioning pattern. Email verification delivery, subscription charging and tenant DNS routing are not configured by this change; configure these before making corresponding commercial or verified-email claims. See docs/TENANTS.md.

Clinical SOP records use the same clinic lock, permission checks and request-key
ledger as other mutations. Health history is readable by Clinical View or Patient
Manage; Billing View alone receives only structured prescription/billing data.
Treatment work notes, health snapshots and file contents are excluded from the
billing projection. Attachment downloads independently require Clinical View and
verify clinic ownership. Downloads are audited by attachment identifier, use
no-store/nosniff and a generated safe filename; PDFs are download-only. Attachment
archives retain original bytes and a reason. Completed clinical notes remain locked.
