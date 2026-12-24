# Tenant accounts and SaaS administration

## Create a clinic account

Open the sign-in page and choose **Create account**.

1. Enter the clinic name, a unique workspace ID and clinic phone number. Workspace IDs use 3–30 lowercase letters, numbers and single hyphens. Availability is checked live and again when creating the account.
2. Enter the owner's full name, email and password. The email becomes the owner sign-in username. Passwords require at least 14 characters, a number and a symbol.
3. Create the clinic account. Save the workspace ID shown on the confirmation screen, then sign in with the owner email and password.
4. Add clinic details, staff and doctor working hours in **Clinic settings**. The clinic's normal patient → appointment → consultation → bill → receipt workflow is unchanged.

The organization/workspace and owner are provisioned together in one transaction, following Zenith ERP's signup structure. Every new tenant starts with an empty patient ledger, its own numbering counters and a clinic Owner role. Public signup cannot grant SaaS administrator access or join another clinic.

The workspace ID identifies the clinic within this application. It does not provision a DNS subdomain. Renewals are recorded by hand; no payment is collected. This change does not configure online subscription billing or email-verification delivery; no trial-price or email-delivery claim is made in the UI.

## SaaS administrator

The original installation account, username **owner**, opens **Clinics**, the one page of SaaS administration. Its existing password is retained.

- **Tabs**: All, **Needs attention** and Suspended. A clinic needs attention when its renewal is due within 30 days or overdue, has no renewal date, or has reached its login limit.
- **Add clinic**: create a clinic, hospital, lab or other account together with its owner login. The workspace ID is made from the name and a strong password is suggested. The sign-in details are shown once, ready to copy and share privately.
- **Manage** a clinic: edit its details, keep private notes, and suspend or reactivate it.
- **Logins**: every login the clinic created (name, username, role, last activity). Disable or enable staff logins, and reset a password. A reset signs that person out everywhere. The owner login cannot be disabled; suspend the clinic instead.
- **Login limit**: the most active logins the clinic may have, owner included. Empty means no limit. The server refuses a new login at the limit. Lowering the limit does not disable existing logins.
- **Yearly renewal**: every new clinic gets a renewal date one year ahead. **Record renewal** stores the payment details and moves the date. A passed date is only a reminder to the administrator: it never blocks a clinic, and the clinic does not see it. Accounts created before this feature have no date until one is set.
- **Download list**: a CSV of the clinics shown by the current tab and search.
- **History of your changes**: what the administrator changed on each clinic.

Suspending a clinic requires a reason and blocks subsequent owner/staff data reads and mutations, including requests using an existing signed-in session. Reactivation restores access. The SaaS pages show account details and totals (patients, appointments, bills), never the patients, clinical notes, invoices or receipts themselves.

**Signup link** provides the URL to share with a new clinic owner. No outgoing invitation/email is sent automatically.

**Internal workspace** opens the original installation's own clinic membership. Existing records there are preserved. Use **SaaS admin** in that workspace to return to platform administration. This switch is available only to the installation's platform administrator and never impersonates another tenant.

## Tenant isolation

Each tenant has a separate Clinic and owner Membership. Authenticated membership supplies organizationPartyId; request payloads cannot choose it. Existing scoped domain queries and explicit returned-row ownership checks protect patient, appointment, clinical and financial records. MRNs, invoice numbers and receipt numbers are scoped to their clinic.

Only the server-side installation bootstrap can establish the initial PlatformAdmin mapping. Registering an owner or creating staff cannot grant that mapping. New workspace IDs have a database uniqueness constraint, and a durable provisioning lock serializes signup validation and creation. Signup retries are idempotent within the same registration session.

Native Moqui authentication, CSRF checks, rate limits and password validation remain in use. New owners can manage their own Doctor and Reception/Cashier accounts, while the platform role is separate from these clinic roles.

## Interface controls

The desktop header's panel button collapses the sidebar to an icon rail. It expands on a second click, and the preference is saved on that browser. Icons retain accessible names and tooltips. Mobile uses a navigation drawer with a close button, outside-click dismissal, Escape support and focus containment.

The sign-in background uses a pointer-responsive diamond lattice: moving highlights tiles, pausing forms a diamond/cross motif, and clicking sends a ripple. The diamond identity assembles four cross arms while its facets separate and return. Reduced-motion preferences disable movement and keep a static mark.
