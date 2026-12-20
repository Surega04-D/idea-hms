# v0.2.0: tenant accounts and platform administrator

Take a database backup with `scripts/Backup-IdeaHms.ps1` before upgrading. Retain the existing database volume and .env.

This version adds the `PlatformAdmin` and `Tenant` entity tables and tenant workspace/organization/signup-key unique indexes. Moqui's configured startup-add-missing creates the new tables and indexes when the application starts. No existing clinic or patient columns are renamed or removed.

On the first session after upgrade, the server's installation bootstrap adds a PlatformAdmin mapping for the existing IDEA clinic owner. It retains that user's password and original clinic Membership. It does not create platform privileges for tenant signups. An explicitly disabled platform mapping is not automatically re-enabled.

The original clinic remains accessible through Internal workspace; it is not relabeled as a newly registered tenant. Existing patient, appointment, visit, billing, audit and staff records remain attached to their original organization.

Restart the Moqui application and reload nginx after adding the component and route definitions. The Windows launcher performs these steps. Browser assets are versioned as v0.2.0 to avoid stale sign-in and navigation modules.

Initial bootstrap is serialized within a server process before acquiring the database row lock, preventing parallel first-page loads from consuming the pool while the owner is provisioned.
