# 015: Simple clinical SOP

Back up PostgreSQL before upgrading. Apply `015-simple-clinical-sop.sql` using the deployment database account, then restart the app and proxy. This additive migration is repeatable. It adds patient health history, visit queue linkage and structured notes/prescriptions, invoice prescription/source snapshots, billing requests and attachment metadata/content tables. It does not rewrite existing clinical notes, invoices, payments or stock movements.

Existing clinics are backfilled with the in-house pharmacy enabled to preserve medicine billing. New signups explicitly start with it disabled. Owners choose the clinic's mode in settings. Turning it off blocks new medicine charges, stock additions and issuing medicine drafts; existing bills, cancellations and stock history remain intact.

Only `/attachment-upload` accepts the larger 16 MB JSON request body needed for a 10 MB base64 attachment. Other mutations keep their 128 KB proxy limit. The upload uses the normal clinic write lock, permissions, CSRF and request-key ledger. Downloads require clinical View access, enforce clinic ownership and use no-store/nosniff headers. PDFs download as attachments; images use a generated filename. Uploaded data stays in PostgreSQL and therefore in its existing backups.

Rollback of application code is possible without dropping added columns or tables. Do not remove attachment tables or stored files during rollback. Validate a backup restore before changing storage policy.
