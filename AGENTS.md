# Working in idea HMS

- This is a focused clinic system. Keep Patients, Appointments, Clinical History and Billing accessible from the patient workspace; add complexity only for a stated requirement.
- Application source follows Moqui's XML entity/service/screen and FreeMarker pattern. Groovy belongs inside XML script CDATA. Browser assets are self-hosted.
- Every record lookup scopes organizationPartyId from authenticated Membership and checks the returned row's organization again. Moqui one() can optimize by primary key: a query condition alone is insufficient for ownership.
- Enforce roles at the service layer and project read payloads by role. Navigation visibility is not authorization. Keep services internal-only and nginx routes allowlisted.
- Acquire the clinic row lock for writes. Preserve decimal arithmetic, request idempotency, permanent invoice numbers, original completed visits and cancellation/refund history.
- Never put credentials, runtime data/logs, backups, patient contents or test traces in Git. .env and .local are private. Do not inspect or change another project's data while working here.
- Run npm run check and relevant browser/API checks. Acceptance fixtures live in a captured temporary clinic and are removed by their exact generated identifiers.
- Restart Moqui after editing services, entities, configuration or FreeMarker templates; cached definitions may otherwise continue running. CSS/JS assets are served directly by nginx.
- Use codex/ for feature branches, explicit paths for staging and draft pull requests for later changes. Do not force-push.
