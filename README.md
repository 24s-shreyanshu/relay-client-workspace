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

1. Import this GitHub repository as a Vercel project. Use Node.js 24.
2. Connect a PostgreSQL database, such as Neon, through Vercel Marketplace or set `DATABASE_URL` to a managed PostgreSQL connection string in the Production environment. A pooled connection is suitable for Vercel Functions. Relay creates its tables on the first API request.
3. Deploy to Production. Open the assigned Vercel domain and use **New project** to test a developer workspace. Open **Mediator sign-in** in a separate browser session to test the invitation.

The production database starts with a fresh workspace. The developer's workspace is associated with its browser cookie. A mediator's invitation grants access to one project and can be revoked by changing that project's password.
