# WorkManaGVi

A simple place for a team's tasks and leads. People paste leads from Excel, see each other's work and ask for help. Everyone signs in with Google at `/workspaces`, then creates a project or joins one with the project ID and password, or with a personal invitation.

A project has five pages: **Home** (my work, who needs help, what the team is doing), **Leads** (table and board), **Tasks**, **Team** and **Settings** (owner and admins only).

## Run locally

Use Node.js 24, run `npm ci`, configure the four Firebase variables described in [Firebase setup](docs/FIREBASE_SETUP.md), and run `npm start`.

Local development uses SQLite in `work/`. Set `DATABASE_URL` for PostgreSQL. Production uses the connected private Vercel Blob store unless a PostgreSQL URL is configured.

## Authentication and existing workspaces

Google sign-in is the only public entry. A server-side session must carry verified Google sign-in proof before any project data, project page, or recovery action is available. The addresses `/developer` (projects a person owns) and `/mediator` (projects a person joined) stay the same so older links keep working; the server decides access from the saved role, never from the address.

Existing Google-linked accounts retain their original workspace ownership. An active, unlinked legacy account session can be upgraded by verified Google sign-in. After Google sign-in, older username-based accounts can also be recovered using Recover existing workspaces. Recovery requires the previous password and transfers project ownership and saved memberships without changing client records. Accounts already connected to a sign-in identity cannot be recovered into another account. No account matching is done by email alone.

Compatibility password-session endpoints can prove a legacy account for linking, but those sessions cannot access project data without Google verification. Project passwords are invitation credentials used after Google sign-in.

## Deployment

Deploy this repository to the existing Vercel project using Node.js 24. Keep the private Blob connection or configure pooled PostgreSQL. The application initializes its additive database schema on the first request. Keep the existing storage and cookie identifiers when upgrading to preserve data and preferences.

## Leads

Owners and admins choose the columns. A project holds up to 1,000 leads and 20 columns, 50 leads on a page. Rows copied from Excel or Google Sheets can be pasted straight onto the Leads page (Ctrl + V): headings are matched to the columns, dates are read day first or month first, repeated leads are left out, and nothing is saved before the check screen is confirmed. CSV, XLSX and selectable-text PDF files work too.

Each lead has one status, shared by the table and the board: New, Contacted, In progress, Proposal sent, Won, Lost. Older values (Assigned, Qualified, Awaiting review, Completed) stay on the leads that use them. Each lead can have one person and one next step with a date. Saving checks the table and lead versions, so two people cannot overwrite each other.

## Tests

Run `npm test`. Tests use isolated SQLite databases and signed test identities against a controlled provider fixture. No production sign-in bypass is included. Real Google consent requires a configured Firebase project and user interaction.

## Branding

The site uses an original WorkManaGVi W mark as its SVG and ICO icon. The original 7.4-second logo film plays once per tab before the new homepage. It has portrait and landscape versions, Skip and Sound controls, a footer replay action, and playback-error/timeout fallbacks. Reduced motion skips automatic playback. Its source is in `motion/`.

## Before you publish

- Fill in `public/site-details.js`: who makes the site, an email address and the price. Anything left empty stays hidden.
- Read `public/privacy.html` and `public/terms.html` and change anything that is not true for you.
- If the site moves to its own domain, change the address in the `og:url` and `og:image` lines of `index.html`, `privacy.html`, `terms.html` and `404.html`, and add the domain in Firebase as described in [Firebase setup](docs/FIREBASE_SETUP.md).

## Roles

| Role | Can do |
| --- | --- |
| Viewer | Look at leads and tasks, and comment |
| Member | Also add and edit leads, take a lead, add tasks and ask for help |
| Admin | Also delete leads, change columns, manage people, settings and all tasks |
| Owner | Also rename or delete the project, and choose admins |

The owner chooses which role new people get, and can change a role on the Team page. **Settings → Limits** is optional: it narrows one person to chosen columns or leads, or asks for approval of their changes. Saving limits replaces the role; choosing a role removes the limits. The server checks every request.

## Upgrading from the version with Developer and Mediator

- The database gets three new tables on the first request. No table or lead is removed.
- People who joined earlier keep exactly the access they had. Someone without edit rights is a Viewer; someone with chosen columns or rows keeps those limits. Choose Member on the Team page to open up their access.
- New people get the role set under **Team → People who join this way start as**. In projects made before this version it is Viewer until the owner changes it.
- The separate pipeline stage and the table status become one status, once for each lead. A stage fills a blank or New status, and Won or Lost also replaces an open status. Otherwise the table status stays. The unused value is shown on the lead.
- Tasks made earlier stay private if they were private. New tasks are visible to everyone in the project unless “Private” is chosen.
- Tasks stay off in projects where they were off. Turn them on from the Tasks page.

## More

- [Leads, roles, suggestions, invitations and imports](docs/WORKFLOWS.md)
- [Task tools and their limits](docs/PROJECT_TOOLS.md)
- [Firebase setup](docs/FIREBASE_SETUP.md)

Run `npm run build` before serving to generate the browser import parser and PDF worker; Vercel runs this build automatically. The existing database backend stores presence as well as project data. For many people at once, configure pooled PostgreSQL rather than the small-workspace Blob snapshot backend.

## New-site integration check

See [feature coverage and verification](docs/INTEGRATION_CHECK.md) for retained features, the restored startup film, tested imports, and capabilities that still require outside services.
