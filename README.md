# WorkManaGVi

WorkManaGVi gives developers and mediators a private shared client workspace. Everyone signs in with Google at `/workspaces` first, then chooses Developer or Mediator. Developers create projects and configure client tables. Mediators join with the project ID and password shared by a developer. Both roles can return to their saved workspaces from the same account.

## Run locally

Use Node.js 24, run `npm ci`, configure the four Firebase variables described in [Firebase setup](docs/FIREBASE_SETUP.md), and run `npm start`.

Local development uses SQLite in `work/`. Set `DATABASE_URL` for PostgreSQL. Production uses the connected private Vercel Blob store unless a PostgreSQL URL is configured.

## Authentication and existing workspaces

Google sign-in is the only public entry. A server-side session must carry verified Google sign-in proof before any project data, role workspace, or recovery action is available. Choosing Developer or Mediator does not grant access to another person's project.

Existing Google-linked accounts retain their original workspace ownership. An active, unlinked legacy account session can be upgraded by verified Google sign-in. After Google sign-in, older username-based accounts can also be recovered using Recover existing workspaces. Recovery requires the previous password and transfers project ownership and saved memberships without changing client records. Accounts already connected to a sign-in identity cannot be recovered into another account. No account matching is done by email alone.

Compatibility password-session endpoints can prove a legacy account for linking, but those sessions cannot access project data without Google verification. Mediator project passwords are invitation credentials used after Google sign-in.

## Deployment

Deploy this repository to the existing Vercel project using Node.js 24. Keep the private Blob connection or configure pooled PostgreSQL. The application initializes its additive database schema on the first request. Keep the existing storage and cookie identifiers when upgrading to preserve data and preferences.

## Client records

Developers configure field names and types. Each Status field has an in-table dropdown with New, In progress, Awaiting review, and Completed. Updates retain the other client fields and use schema and row versions to protect against conflicting edits. Changing a project password revokes mediator memberships and prior invitation sessions.

## Tests

Run `npm test`. Tests use isolated SQLite databases and signed test identities against a controlled provider fixture. No production sign-in bypass is included. Real Google consent requires a configured Firebase project and user interaction.

## Branding

The site uses an original WorkManaGVi W route mark, SVG/ICO favicon, and a 7.4-second cinematic startup film at 60 fps, with dedicated landscape and portrait edits. The intro plays once per tab, includes optional sound and a skip control, respects reduced-motion preferences, and can be replayed from the homepage footer. Motion source and rendering notes are in `motion/README.md`.

## Workspace card actions

Each saved workspace has a three-dot menu. Developers can rename it, edit its table or client records, and permanently delete it after entering the project ID. Deletion removes its records and all mediator memberships. Mediators can edit client records or remove their own membership; removal leaves the shared project intact and they can rejoin with valid project credentials. All actions require Google authentication and server-side ownership or membership checks.

## Mediator permissions, presence, and change history

Developers open **Control** above the client table. The activity button at the top right, or **Activity & people** inside Control, opens member activity and the editing master switches. Every mediator, including existing members, starts view-only unless the developer grants editing for that person and project. This permission applies to records and status fields; table layout, deleting records, and project administration remain developer-only. Permission removal is enforced by the server on the next write, and leaving or rotating the project password clears grants. Record edits and permission changes are attributed to the authenticated account in Recent changes. The latest 50 entries are shown and up to 200 retained; this is a bounded operational history, not a permanent audit archive.

The green dot and laptop show people actively using this workspace. Heartbeats run about every 30 seconds while the tab is visible. A live person must have a current Google session, workspace access, a heartbeat within 75 seconds, and activity within two minutes. Background tabs report away; disconnected tabs age out. Signed in counts unique authorized people with an unexpired Google session that opened the workspace, even if currently idle or away. Tabs and devices are deduplicated by account, and signing out removes the relevant session's presence. Only developers can view the member identities and edit history; mediators see aggregate counts and their own editing permission.

The existing database backend stores presence as well as project data. For high concurrent traffic, configure pooled PostgreSQL rather than the small-workspace Blob snapshot backend.

## Control: assign editable columns and rows

Developers open Control from the client-table toolbar or sidebar, or directly from an owned workspace card (also in its three-dot menu). Choose a mediator, enable editing, select the editable columns, and choose all rows or specific client rows. Save control applies the assignment to that person in that workspace. These are editing restrictions; authorized mediators can still view the client table.

Record forms and status menus respect those assignments, and the API rejects changes to unassigned columns or rows. Partial mediator updates preserve locked fields. Assignments and client edits appear in Recent changes. Live presence refreshes the current assignment so an open mediator form can lose editing access safely. Saving checks the current table version and permission revision to prevent stale settings from overwriting newer changes.

Existing editing grants keep their prior access until the developer configures Control. Saving an explicit column selection locks new columns by default. All rows includes future rows; Only selected rows does not. Deleting assigned rows or columns never grants replacement cells. Turning editing off and on preserves the selected limits. Leaving a workspace or changing its project password removes its permission settings.

## Workspace workflows

WorkManaGVi now includes private viewing scopes, email-bound invitations, edit approvals and restoration, an assigned lead pipeline with in-app follow-ups, and self-service CSV/XLSX/selectable-text PDF imports. See [workflow behavior and limits](docs/WORKFLOWS.md). Run `npm run build` before serving to generate the local browser import parser and PDF worker; Vercel runs this build automatically.

The public homepage also includes a lightweight 12-second workflow video with four selectable chapters: Import, Control, Review, and Follow up. It uses example data, offers pause/play, pauses out of view, and defaults to a still poster for reduced motion. See `motion/README.md` for rendering instructions.

A narrow scrolling photo strip sits directly below the public navigation and above the hero. It illustrates five app features with large-type vector previews and synthetic demo data, with Day/Dark assets and a high-contrast ink gradient, without visible controls. The animated workflow tour remains in the hero.

Developers can use **Upload CSV / PDF** from the client table’s **More** menu. Empty workspaces automatically build fields from the file headers, preview the records, and save the new table on confirmation. Existing tables keep their records and use the add-records flow. Selectable-text table PDFs are supported; scanned PDFs need OCR or conversion first.

Optional project planning is available in **Tasks → Start simple**. Owners can enable Planning, Progress reports, Extra details, Simple rules and Work requests under **Tasks → More → Project tools**. See [feature coverage and setup requirements](docs/PROJECT_TOOLS.md) for the supplied Jira feature list, simple labels, implemented behavior and limitations.
