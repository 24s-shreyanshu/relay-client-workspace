# Relay

Relay gives developers and mediators a shared client table. Developers create projects, set mediator passwords, and choose the number and names of table columns. Mediators sign in at `/mediator` with their project ID and password and can update client records.

## Run locally

Use Node.js 24 and run:

```sh
npm ci
npm start
```

Open `http://localhost:3000`. Local development uses SQLite by default and keeps the database in `work/`. Set `DATABASE_URL` to use PostgreSQL locally.

## Deploy on Vercel

1. Import this GitHub repository as a Vercel project or deploy its source files directly. Use Node.js 24.
2. Connect a **private Vercel Blob** store to the project in Production for a small shared workspace, or set `DATABASE_URL` to a managed PostgreSQL connection string. Vercel injects the Blob connection automatically. The Blob backend stores one SQLite snapshot and uses conditional writes for concurrent updates. For larger workspaces, use a pooled PostgreSQL connection. Relay creates the tables on the first API request.
3. Deploy to Production. Open the assigned Vercel domain and use **New project** to test a developer workspace. Open **Mediator sign-in** in a separate browser session to test the invitation.

The production database starts with a fresh workspace. The developer's workspace is associated with its browser cookie. A mediator's invitation grants access to one project and can be revoked by changing that project's password.
