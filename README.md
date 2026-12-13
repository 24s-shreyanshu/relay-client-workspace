# ScopeGivi

ScopeGivi gives developers and mediators a private shared client workspace. Everyone signs in with Google at `/workspaces` first, then chooses Developer or Mediator. Developers create projects and configure client tables. Mediators join with the project ID and password shared by a developer. Both roles can return to their saved workspaces from the same account.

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

The site uses the ScopeGivi SG monogram, SVG/ICO favicon, and a 2.9-second startup film. The intro plays once per tab, supports skipping, and respects reduced-motion preferences.

## Workspace card actions

Each saved workspace has a three-dot menu. Developers can rename it, edit its table or client records, and permanently delete it after entering the project ID. Deletion removes its records and all mediator memberships. Mediators can edit client records or remove their own membership; removal leaves the shared project intact and they can rejoin with valid project credentials. All actions require Google authentication and server-side ownership or membership checks.
