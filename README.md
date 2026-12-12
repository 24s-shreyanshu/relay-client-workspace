# ScopeGivi

ScopeGivi gives developers and mediators a shared client table. Developers create an account at `/developer` to manage projects, choose the table layout, and set mediator passwords. Mediators sign in at `/mediator` with their project ID and password and can update client records. The public homepage keeps client information behind sign-in. At `/workspaces`, one personal account lists owned developer projects and joined mediator workspaces across devices.

If you created projects before developer accounts were introduced, create your account in the same browser and on the same site so ScopeGivi can attach those projects to your account.

## Run locally

Use Node.js 24 and run:

```sh
npm ci
npm start
```

Open `http://localhost:3000`. Local development uses SQLite by default and keeps the database in `work/`. Set `DATABASE_URL` to use PostgreSQL locally.

## Deploy on Vercel

1. Import this GitHub repository as a Vercel project or deploy its source files directly. Use Node.js 24.
2. Connect a **private Vercel Blob** store to the project in Production for a small shared workspace, or set `DATABASE_URL` to a managed PostgreSQL connection string. Vercel injects the Blob connection automatically. The Blob backend stores one SQLite snapshot and uses conditional writes for concurrent updates. For larger workspaces, use a pooled PostgreSQL connection. ScopeGivi creates the tables on the first API request.
3. Deploy to Production. Open the assigned Vercel domain, create a developer account, and use **New project** to test a developer workspace. Open **Mediator** in a separate browser session to test the invitation.

A new developer account starts with an empty workspace. A mediator's invitation grants access to one project and can be revoked by changing that project's password.

## Personal accounts and workspace history

Existing developer accounts also work at `/workspaces`. Mediators can create a personal ScopeGivi account, join each project once with its project ID and password, and return through the same account. Access remains checked on the server. Project password rotation revokes saved mediator memberships and active project sessions.

Google and verified phone sign-in are implemented using Firebase Authentication, with server-side signature, audience, issuer, sign-in-age, account-status, and revocation checks. They require Firebase configuration before their buttons appear. Existing accounts can connect new sign-in identities from the workspace dashboard. Accounts are never merged solely by matching email.

Follow [Firebase setup](docs/FIREBASE_SETUP.md) to activate the providers. No service-account private key is required.

## Tests

Run `npm test` with Node.js 24. Tests use an isolated local database and controlled identity-provider responses. Real Google consent and SMS delivery require a configured Firebase project and a final integration check.

## ScopeGivi branding

The site uses a shared SG monogram, ScopeGivi wordmark, SVG/ICO favicon, and a 2.9-second startup film at `/scopegivi-intro.mp4`. The film plays once per tab on the homepage, supports skipping, and is omitted for reduced-motion preferences. Existing session, database, and preference identifiers remain compatible with the original installation.
