# WorkManaGVi workspace workflows

Google sign-in remains the first step. Owners manage projects and members in the same existing workspace; existing client records are not migrated or replaced.

## Control and private viewing

Control is available inside a developer workspace and from its workspace card. Set visible columns and rows independently from editable columns and rows. Mediator API responses, dashboard record counts, pipeline records, suggestion lists and source metadata respect the viewing scope. An edit must also be within the viewing scope. New legacy-password members retain the previous view-all default; editing remains off until granted. New personal invitations default to no visible records. Restrict viewing before granting sensitive access.

Viewing restrictions survive leaving and shared-password rejoining; editing grants do not. Developer account recovery carries viewing restrictions forward. Permission checks run on every request. An open mediator page checks activity and permission changes about every 30 seconds and clears visible cached content when the viewing scope changes.

Project access supports email-bound, single-use invitation links with 1, 3 or 7 day expiry, revocation, member removal, and disabling shared-password joins. Tokens are random and stored hashed. A matching verified Google email is required. Links are copied and shared manually; no email sender is configured. Revoking a member blocks shared-password rejoining until the owner creates a new personal invitation.

## Reviews and restoration

Control can require approval for every client edit or selected fields. Mediators can also voluntarily suggest an edit. Suggestions require a reason and can include an HTTP/HTTPS evidence link. Pending suggestions do not alter client data. Developers can approve, reject or request clarification; the author can reply and resubmit. Approval rechecks current membership, field/row access, table layout and record version. Concurrent changes cause a conflict instead of overwriting another edit.

Change history shows the latest 100 field revisions, with up to 500 retained per project. Restore requires a reason and checks layout and the affected field values before reverting. It changes only fields recorded by that revision. Restoration is blocked when newer values conflict. Edits made before this release have no restorable revisions. The older activity log remains separate and bounded to 200 entries.

## Pipeline and follow-ups

Stages: New, Assigned, Contacted, Qualified, Proposal sent, Won, Lost. This pipeline is separate from custom Status columns so existing data stays intact. Developers assign a member, due date, next action and completion state. A mediator needs explicit pipeline permission, row editing permission, visible access and assignment to update a lead. Mediators cannot reassign leads. Won/Lost updates always require approval; review-all also covers pipeline updates.

My work today includes own open follow-ups, due today, overdue and unassigned filters. Dates use the viewer's local calendar. Reminders appear in the app; email, SMS and push notifications are not configured.

## Imports and private originals

**Upload CSV / PDF**, **Edit table**, **Control**, and **Share project** are grouped under **More** above the developer’s client table. **Add client** remains the primary table action. In an empty workspace, **Create table automatically from file headers** preserves the file’s field names and order, detects compatible field types, and replaces the starter columns only when the reviewed import is confirmed. The table and its records are saved together. Blank, duplicate, overlong, or excess headers are rejected with guidance; arbitrary status values stay text instead of being discarded. A non-empty workspace uses **Add records to the existing table** and cannot be replaced through automatic creation.

Import leads accepts CSV, XLSX worksheets and selectable-text table PDFs up to 2 MB. Parsing occurs locally in the browser. Preview supports 1,000 rows and 50 source columns. Preview cells are editable, rows can be excluded, and source columns map to existing fields or new typed fields. Server validation enforces email, date, status and length rules, table capacity and duplicate checks. The existing workspace limits remain 200 records and 20 columns. PDF extraction is approximate and must be manually reviewed; image-only PDFs need OCR or conversion first. No AI or third-party OCR service receives the file.

Duplicates match email, normalized phone, website domain or exact rows when no identity field is available. Skip is the default; intentional duplicate inclusion is available. Preview fingerprints and table versions prevent saving stale mappings. Import batch IDs make confirmation retries idempotent. Unmapped Status fields start as New.

Originals upload only on confirmed import, to private Vercel Blob in production or a private local development directory. Downloads require owner access; mediators cannot download originals because they may contain hidden records. Each imported record carries filename, source row and PDF page metadata when available. A project supports up to 30 originals. Deleting a project removes originals after the database commit, with best-effort storage cleanup if the provider is unavailable.

## Storage and operations

This release adds tables without modifying existing project data. Existing production uses a private SQLite snapshot in Vercel Blob with conditional writes and retries. PostgreSQL is also supported through DATABASE_URL, but this release does not migrate storage. Snapshot writes serialize the prototype's updates; a normalized PostgreSQL model and load testing are needed before claiming large concurrent user capacity. Presence is approximate (30 second checks, 75 second stale cutoff, 2 minute activity window), and counts unique Google accounts rather than browser tabs.

Run `npm ci`, `npm run build`, and `npm test`. Vercel must use `npm run build`; the browser parser and PDF worker are generated under public/vendor and excluded from Git. The test identity provider is isolated to child test processes; production retains Firebase signature and account verification.

## Workspace navigation

Overview, Client table, Tasks, and My work today are the main developer destinations. More tools contains reviews, the lead pipeline, change history, import, and a People & access group for Control and Project access. Deep links open the relevant group automatically. Mediators see only their existing destinations. Workspace-card actions remain in the three-dot menu.

## Optional project tasks

Task planning has its own data and permissions, without changing the client table. Owners start with a short task form and can opt into project tools. See [PROJECT_TOOLS.md](PROJECT_TOOLS.md) for the full supplied feature inventory, native implementations, limits, and services that require separate setup.
