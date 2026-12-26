# Project tools and the supplied Jira feature list

WorkManaGVi has five project pages: Home, Leads, Tasks, Team and Settings. Settings is available to owners and admins. Open Tasks and choose Turn on tasks; optional Planning, Progress reports, Extra details, Rules and Work requests are under Tasks → More → Task settings. Task creation initially shows the name, person and deadline, with other details under More details.

This is a native WorkManaGVi implementation, not an embedded Jira application or a connected Atlassian account. The following inventory distinguishes implemented behavior from service-dependent and deferred work. A row marked partial is not a claim of full Jira parity.

| Supplied capability | Simple label | Current behavior |
|---|---|---|
| Spaces / projects | Projects | Existing private workspaces and their client tables, plus independent task planning. |
| Work items / issues | Tasks | Persistent task cards with ownership, due date, priority and description. |
| Work types | Kind of work | Goal, Feature, Task, Fix, Request, Step. |
| Hierarchy | Part of / smaller steps | Parent tasks, Goal progress and checklists. Parent loops are rejected. |
| Fields | Task details | Standard fields stay in the short form or More details. |
| Custom fields | Extra details | Optional text, number, date and choice fields. |
| Formula fields | Calculation | Safe add/subtract/multiply/divide of two number fields. AI-written formulas require a provider and are not implemented. |
| Labels and components | Tags / work area | Tags and an optional work-area field. |
| Linked work items | Waiting for / related work / duplicate of | Same-project links. Dependency and hierarchy loops are rejected; inaccessible links are omitted from responses. |
| Attachments | Files | Private PDF, PNG, JPG, TXT and CSV attachments, up to 2 MB each and 8 per task; shared project source-file limit is 30. |
| Story points and estimates | Size / estimated hours | Small/Medium/Large and hours. Numeric story-point planning is not provided. |
| Time tracking | Log time | Manual dated hour entries and notes. No background timer. |
| History | Task history | Up to 1,500 task/tool events, separate from the existing client revision system. |
| Templates | Project starters | Website delivery, software delivery and customer-request starters. |
| Scrum board | Board + work cycles | Optional work periods and the same simple task board. No Scrum-specific terminology. |
| Kanban board | Board | Drag between work steps or use accessible step controls. |
| Swimlanes | Group by | Group board cards by person or kind of work. |
| WIP limits | Work limits | Warnings when a visible step exceeds its configured task limit. |
| Backlog | Upcoming work | Tasks still To do without a work cycle. |
| List view | List | Task table with optional custom fields and bulk selection. |
| Timeline | Timeline | Creation-to-deadline bars within a 60-day window. Not predictive scheduling. |
| Calendar | Calendar | Due-date calendar, with month navigation. |
| Summary | Progress | Task counts, completed/overdue work and delivery-time metrics. |
| Sprints | Work cycles | Named start/end periods and planned/active/finished state. Completion snapshots at close. |
| Releases / versions | Deliveries | Group tasks into a planned delivery and track progress. |
| Goals | Goals | Larger results with child-task completion. |
| Capacity view | Workload and time | Open estimated hours against a project-wide weekly capacity, plus time logged. Individual calendars/leave are not modeled. |
| Dependencies | Waiting for | Completion is blocked while prerequisite work is unfinished. |
| Advanced Roadmaps | Multi-project planning | Partial: permission-filtered task search across up to 50 accessible projects. A shared cross-team scheduling/forecasting engine is not implemented. |
| Jira Planner | Draft a plan | AI provider setup and an approval policy are required; unavailable in this release. |
| Workflows | Work steps | Owner/admin-configured steps; To do first, Review available, Done last. |
| Workflow rules | Before completion | Optional owner/date requirements, mandatory checklist/dependency completion. General-purpose conditional logic is deferred. |
| Approvals | Approve completion | Optional owner/admin approval; assignees send to Review and cannot bypass completion approval. |
| Automation | Simple rules | Creation/step-change triggers can assign a person, set priority or add a tag. No scheduled/background/email automation. |
| Forms | Work requests | Member requests and owner/admin-created public links. Public links expire in 7 days, can be revoked, and expose no tasks. Public requests require reply email and are limited to 10 successful requests per source address per hour. |
| Comments / mentions | Discussion / notify someone | Comments and in-app notices to people allowed to view the task. |
| Notifications | Updates | In-app notices. Email, SMS and push require a delivery provider. |
| Watchers / votes | Follow task / support | Personal following and support counts. |
| Mobile app | Mobile web | Responsive browser experience; List is the default on small screens. No native mobile application is supplied. |
| Basic search | Find tasks | Title, description and tag search, plus step/person/priority/type/cycle/delivery filters. |
| JQL | Filter | Visual exact-match filters; a JQL parser is not supplied. |
| Natural-language search | Guided search | Supported phrases include my, overdue, due today and urgent. This is deterministic phrase handling, not general AI understanding. |
| Saved filters | Saved views | Personal or manager-shared filters. Sharing a view does not expand task access. |
| Bulk change | Change selected tasks | Owner/admin bulk step, priority or assignment changes, validated atomically. |
| Multi-site search | Search all projects | Searches accessible WorkManaGVi projects. External Jira sites are not connected. |
| Dashboards | Progress / choose charts | Optional task reports with personal chart visibility choices saved in this browser. |
| Burndown | Remaining work | Fourteen-day remaining work based on task creation/completion dates and the current selection. Historical scope changes are not reconstructed. |
| Burnup | Finished work | Cumulative completed work from current task dates. |
| Velocity | Completed per work cycle | Current cycle completions and retained close snapshots. |
| Sprint report | Work-cycle progress | Current task completion and done/total at cycle close. Rollover automation is not provided. |
| Cumulative flow | Flow over time | Daily work-step distribution using the retained task events. Accuracy depends on retained history. |
| Control chart | Time to finish | Up to 40 completed-task durations from first work to completion, with an average line. |
| Epic/version reports | Goal / delivery progress | Completion counts for visible work. |
| Created vs resolved | New and finished | Fourteen-day created/completed counts and daily completions. |
| Workload / time reports | Workload and time | Estimated open hours and manual logged time by person. |
| Deployment reports | Code delivery reports | Needs a code-provider connection; no deployment data is synthesized. |
| Rovo Chat | Work assistant | Requires AI-provider configuration; not implemented. |
| AI agents | Assistants | Requires an AI provider, scoped tool permissions and execution infrastructure; not implemented. |
| Delivery Agent | Automatic updates | Requires AI and scheduled-job configuration; not implemented. |
| AI space setup | Guided setup | Native starters are implemented; AI-generated setup is not. |
| Agent sessions | Assistant activity | No AI agent execution exists to display. |
| Loom updates | Meeting updates | Requires meeting-service authorization and AI; not implemented. |
| Rovo MCP | AI-tool connection | No MCP server for WorkManaGVi is published. |
| Developer tools | Code connections | External authorization/webhooks are required; no code account is connected by this release. |
| Confluence | Documents and notes | Task descriptions/discussion are native. No Confluence connection or document knowledge base. |
| Slack / Teams | Chat connections | Requires authorization and notification configuration; not connected. |
| Marketplace | Add-on tools | A marketplace and extension execution system are not implemented. |
| APIs / webhooks | Connections | Same-origin authenticated task APIs are implemented. Public request endpoints accept new requests only. External API tokens, OAuth and outgoing webhooks are not provided. |
| Import / export | Import tasks / export tasks | CSV export of visible selected work; file import with preview for supported task headers. Up to 100 rows per import, with batch idempotency. Not a full-fidelity Jira migration. |
| Roles / permissions | Owner / Admin / Member / Viewer / Custom | Owners and admins manage tasks. Members create and edit their own tasks and update assigned work; viewers can comment on visible tasks. Custom lead editing limits and per-task update grants remain enforced. |
| Work-item security | Who can see this task? | Everyone in this project by default; a Private option limits a task to the owner, admins, creator and assignee. Files, history, searches and notices enforce task visibility server-side. |
| Audit logs | Task history | Bounded manager tool events and task activity. No immutable enterprise audit retention. |
| SSO | Google sign-in / company sign-in | Existing verified Google sign-in remains. SAML/OIDC enterprise-provider integration is not implemented. |
| Data residency | Storage region | Infrastructure-dependent; no region-changing control or migration is claimed. |
| IP allowlisting | Approved networks | Requires verified network policies/firewall configuration; not enabled by this release. |
| Sandbox | Test workspace | Isolated automated tests exist. No owner-managed production-data sandbox is provisioned. |
| Release tracks | Update schedule | No customer-selectable platform release channel is implemented. |
| Archiving | Archive task / task planning | Task records and planning can be archived/reopened. Full client-project archiving is deferred. |
| Admin insights | Project progress | Native project task metrics. Organization-wide adoption analytics are not collected. |

## Storage, access and operational limits

Task planning is stored in a new `project_planning` table linked to a project, without rewriting its client-table JSON. The planning document has a revision, each task has a version, and mutations run through the existing database transaction/conditional-snapshot mechanism. Project deletion cascades planning and reuses private source-file cleanup. PostgreSQL remains supported, but the existing Blob-backed SQLite storage is not migrated by this change. No claim of enterprise concurrency is made.

A project supports 500 task cards including archived cards, 12 extra fields, 30 cycles and 30 deliveries, 20 rules, 30 checklist entries/task, 100 comments/task and 200 time entries/task. The total planning document is limited to 2 MB. Archive preserves data and does not bypass the document limit. Owners and admins can permanently remove an archived task after entering its task number, once other task links to it have been removed. Original source files remain in Settings. Cross-project search returns at most 100 tasks across up to 50 accessible projects. Lead tables support 1,000 records and 20 columns.

New tasks are visible to everyone in the project. Private tasks are visible to the owner, admins, creator and assignee. Tasks made before roles were added keep the visibility they had. Assigning a task explicitly shares that whole task, including description, custom details, comments and files. Existing client row/field permissions remain separate and unchanged. Members add tasks, edit the ones they added, and move the ones they do or added. Everyone who can see a task can comment and follow it. The person doing a task can ask for help, which tells everyone who can see it. Only the owner and admins manage all tasks, fields, plans and rules, or approve completion. Request submission is a separately enabled capability.

Public request links are optional bearer links with revocation/expiry and bounded intake. They do not grant project membership. Stronger public anti-abuse controls such as CAPTCHA and email verification need service setup before unrestricted public promotion.

## Setup requirements for later connections

No provider is selected or charged by this release. These are prerequisites for a future implementation, not switches that enable an existing integration. Keep credentials in server-side Vercel environment variables; do not paste them into chat or task fields.

| Service | What is needed before implementation |
|---|---|
| AI planning, chat and suggestions | Choose an AI provider and model, configure its server-side credential, set spending limits, and decide which project data may leave WorkManaGVi. Generated plans must be reviewed before creating or changing work. |
| AI agents and scheduled updates | The AI setup above, plus a durable job queue/worker, scoped permissions, execution records, cancellation and owner approval for actions. |
| GitHub, GitLab or Bitbucket | Register the provider app, configure callback URLs and a webhook signing secret, request minimum repository permissions, and let each project owner authorize the repositories they choose. Deployment reports need actual release/deployment events. |
| Slack, Teams or document services | Register an app with the chosen service, configure OAuth callbacks and scoped access, obtain workspace administrator authorization where required, and implement signed event delivery and revocation. |
| Meeting summaries | Choose the meeting/transcript service, obtain participant consent and scoped authorization, and configure an AI provider. Suggested changes need review before saving. |
| Email, SMS or push reminders | Choose a delivery provider, configure sender/domain verification or push credentials, and add a scheduler with retries, unsubscribe preferences and duplicate prevention. In-app notices already work. |
| Company sign-in | Choose an identity provider and its SAML/OIDC support, verify the organization domain, configure callback/metadata values and map groups to project access. Existing Google sign-in is separate and already available. |
| Public intake at broad scale | Add a CAPTCHA/abuse-control service, verified reply addresses if needed, and shared rate limiting. Existing links already have expiry, revocation and bounded intake. |
| Large-scale storage and controls | Provision PostgreSQL and private object storage, plan a verified migration from the current Blob snapshot, configure backups and load testing, and choose the storage region. Network restrictions, customer sandboxes and immutable audit retention need infrastructure and operational policies. |
| External APIs, webhooks or MCP | Design scoped credentials/OAuth, event signatures, revocation, quotas and an API version policy, then implement the adapter. The current authenticated same-origin APIs do not grant external access. |

Provider setup does not itself implement these capabilities. Their development and an end-to-end authorization check are still required before the Setup required label can be removed.

## Validation

Run `npm run build` and `npm test`. Planning tests cover permission filtering, unauthorized actions, stale versions, dependency/hierarchy protection, checklist/approval rules, private attachments, formula validation, rules, atomic bulk changes/imports, retry behavior, revocation, project deletion and preservation of client data. Browser checks exercise the short setup, task creation, discussion/time, optional tools, plans, rules, all views, mobile overflow and public request submission with isolated synthetic identities and data.
