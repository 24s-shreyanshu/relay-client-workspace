# How leads, people and changes work

## Roles and limits

See the role table in the [README](../README.md). Roles are checked on every request. Teammates see each other's names and roles; email addresses are shown only to the owner and admins.

**Settings → Limits** narrows one person: which columns and leads they can see, which they can change, and whether their changes need approval. Limits apply to the table, the board, counts, suggestions and change history. Only leads and columns the person can see can be opened for editing. Changing the project password removes everyone except the owner until they join with the new one. Their role comes back then, except that an admin returns as a Member. A person with limits keeps the limits on what they can see, but the right to change leads must be given again.

An open page checks for role changes, new leads, tasks and comments about every 30 seconds.

## Invitations

Everyone can use the same link with the project password, or the owner and admins can invite one Google email. Personal links work once, for 1, 3 or 7 days, and carry a role. Tokens are random and stored hashed. No email is sent: copy the link and send it yourself. A removed person cannot come back with the project password; they need a personal invitation.

## Suggestions and undo

If a person's changes need approval, or they choose to suggest a change, the lead stays as it is until the owner or an admin accepts. They can also reject it or ask a question. Accepting checks the person's access and the lead's version again. For people with limits, marking a lead Won or Lost always needs approval.

**Settings → Change history** lists the latest 100 changes (up to 500 are kept). Undo is refused if someone changed the same value later.

## Board and next steps

The board shows the same status as the table. Members can take a free lead, let it go, set the next step and date, and move it. The owner and admins can give a lead to anyone. Dates use the viewer's own calendar. Reminders appear in the app; no email or SMS is sent.

## Pasting and files

Pasting accepts up to 1,000 rows and 50 columns. In an empty table the headings become the columns. Otherwise headings are matched to the columns you have, and only the owner and admins can add new ones. Rows with a problem are listed first and can be corrected or left out. If a teammate changes the table while you are checking, your rows are checked again.

Files (CSV, XLSX, selectable-text PDF) can be up to 2 MB and are read in the browser. Scanned PDFs need OCR first. The original file is kept privately after the import is confirmed; only the owner and admins can download it. A project keeps up to 30 files. Pasted rows have no file.

Repeated leads are found by email, phone, website, or an identical row. The server checks types, limits and versions again before saving, and confirming twice never adds the rows twice.

## Storage

Production uses a private SQLite snapshot in Vercel Blob with conditional writes and retries; PostgreSQL is supported through DATABASE_URL. Snapshot writes happen one after another, so load testing and PostgreSQL are needed before claiming many people at once. Presence is approximate: 30 second checks, away after 75 seconds without one.

Run `npm ci`, `npm run build` and `npm test`. The test sign-in is used only by the tests; production always verifies Google sign-in through Firebase.
