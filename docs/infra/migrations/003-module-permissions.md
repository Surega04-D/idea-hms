# Clinic staff module permissions

Back up the database before upgrading. This change adds the nullable
`membership.permissions_json` text column. With this repository's
`startup-add-missing="true"`, Moqui adds it when the application is restarted.
For a deployment with automatic schema additions disabled, apply this additive
migration before restarting:

```sql
ALTER TABLE membership ADD COLUMN IF NOT EXISTS permissions_json TEXT;
```

No staff, patient, appointment or billing rows are deleted or rewritten. Null
permissions retain the previous Doctor or Reception role defaults. An explicit
empty list grants no modules. Owners always receive every clinic permission,
including settings and staff management, regardless of a stored override.

In Clinic settings, use **Add staff** or **Edit access** next to an existing user.
Choose View and Manage permissions per module. Manage implies View; appointment,
clinical and billing permissions also require patient visibility. Doctor role
identity still controls appointment assignment and limits doctors to editing
their own consultations. Staff with clinical management can transcribe a doctor's
notes, with actions attributed to their own account. Refunds and invoice
cancellations remain owner-only. SaaS administration remains separate.

Permissions are checked on every state request and again after the clinic write
lock for mutations, including request replays. Existing sessions pick up changes
without signing in again. Idle visible screens refresh every 30 seconds and on
window focus. Restricted modules, patient tabs and mutation controls are hidden;
restricted data is omitted from the state payload.

Reference: Care's permission checkboxes and user-role editing:

- https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Admin/Roles/RoleForm.tsx
- https://github.com/amalnathkp13-boop/care/blob/develop/frontend/src/pages/Facility/settings/organizations/components/EditFacilityUserRoleSheet.tsx

Verification: `npm run check` and `npm test`. Module access tests use two temporary
clinics, verify UI and API restrictions and remove only their captured records.
Rollback: restore the previous application version; leave the unused nullable
column in place. Previous versions do not enforce custom grants, so do not roll
back while relying on those restrictions.
