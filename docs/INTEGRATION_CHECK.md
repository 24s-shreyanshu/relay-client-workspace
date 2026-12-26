# New-site integration: feature check

The uploaded `workmanagvi-new-site.zip` was integrated against the deployed project at `cc304a2`. The new homepage, Hanken Grotesk font, mobile menu, interactive lead journey, lead-board demos, saved-Won celebration, loading states, legal pages, share image and custom 404 are included. Existing account, database, permission, lead and task service modules are retained.

## Restored and corrected

- Restored the original 7.4-second startup logo film, portrait and landscape media, poster, server routes, Skip/Sound controls and footer replay. These were missing from the ZIP. The film still plays once per tab, skips automatic playback for reduced motion and reveals the homepage on playback failure.
- Kept the new homepage animations paused and its floating card hidden behind the startup film; scenes resume after it closes.
- Fixed the saved-Won celebration in the table edit form and board detail dialog. The effect now appears after a successful save and after the dialog closes; approval requests do not celebrate an unsaved result.
- Corrected the privacy page: teammates see names, while only owners/admins see email addresses. Private task visibility is described separately.
- Updated the project-tools guide to match the five-page navigation, task role controls and 1,000-lead limit.

## Existing native features retained

| Area | Included capabilities | Verification |
|---|---|---|
| Accounts and projects | Google-first access, saved projects, create/join, project ID/password links, account recovery, rename/delete, leaving a shared project | Account/security tests and role browser checks |
| Team access | Owner/Admin/Member/Viewer roles, custom row/column viewing and editing limits, review requirements, email-bound invitations, revocation, live presence | Account, feature and team tests; Owner/Member/Viewer pages at 320, 390, 1024 and 1440 px |
| Lead tables | Editable fields and types, up to 1,000 leads/20 columns, search, filters, pagination, add/edit/delete and stale-edit protection | File-table, paste and team tests; table browser checks |
| Paste and file imports | Copied spreadsheet cells, header matching, dates, duplicates, preview/correction, CSV/XLSX/selectable-text PDF, original private files | Real browser imports of all three file types, exact-column checks and source retention; paste/import tests |
| Shared lead work | Table/board status sync, assignment, taking a lead, next step/date, closing status checks and Won decoration after saving | Team/feature tests, browser board-to-table updates, and successful Won saves/visible celebrations from both edit forms |
| Reviews and history | Suggestions, approval/rejection, questions, revisions, safe undo and bounded change history | Feature/security tests |
| Home and teamwork | My work, team activity, help requests, unread updates, comments, mentions, task following and support | Team/planning tests; role browser checks and task discussion |
| Tasks | Work kinds, goals/children, checklists, assignment, priority, due dates, effort/estimates, dependencies, related/duplicate links, files, time and task history | Planning/security tests and browser task checks |
| Views and planning | Board, List, Calendar, Timeline, goals, work cycles, deliveries, workload and progress charts | Planning tests; Board/List/Calendar/Plans/Progress browser checks at 390 and 1440 px, plus Timeline |
| Optional tools | Custom fields/calculations, project starters, simple rules, saved filters, bulk changes, cross-project search, task import/export, private tasks, archiving and confirmed removal | Planning tests; optional-tool controls and formula-safe task CSV download |
| Requests | Enabled member requests, expiring/revocable public request links that expose no existing tasks | Planning tests and a real isolated public-form submission |
| Public pages | Local-only demos, typed lead-name safety, duplicate preview, board move/undo, theme switching, mobile menu, Privacy/Terms and 404 | Browser checks from 320 to 1440 px, script-error checks and confirmation that demos make no private API calls |
| Intro and accessibility | Original video, mobile source, automatic homepage reveal, Skip/replay, muted playback and reduced motion | Browser video playback, reveal and scene-resume checks; fallback coverage retained |

`npm run build` and all 16 `npm test` checks pass. Browser checks use isolated synthetic identities and data, never production accounts or client records.

## Service-dependent and partial capabilities

No AI, code-hosting, chat, email/SMS/push or company identity provider is configured by this ZIP. Their controls remain **Setup required**; their absence is not concealed behind working-looking buttons. Enterprise security, advanced cross-team forecasting and other partial/deferred items remain listed in [PROJECT_TOOLS.md](PROJECT_TOOLS.md), together with limits and setup requirements. This integration preserves the current native product; it does not claim complete Jira parity.

Scanned PDFs still need OCR or conversion to CSV/XLSX; native PDF import requires selectable text. Data remains on the existing configured database/private storage connection; this release does not migrate it to another service. Optional maker/contact/pricing fields remain hidden until the operator supplies their values.
