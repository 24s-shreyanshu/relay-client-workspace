import { randomUUID, randomBytes, createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { get } from "@vercel/blob";
import { fail } from "./workspace-features.mjs";
import {
  canEditProject,
  manages,
  person,
  roleFor,
  teammate,
} from "./workspace-access.mjs";
import { saveSource } from "./workspace-imports.mjs";
const kinds = ["Goal", "Feature", "Task", "Fix", "Request", "Step"],
  priorities = ["Low", "Normal", "High", "Urgent"];
const initial = () => ({
  revision: 0,
  nextNumber: 1,
  settings: {
    enabled: false,
    planning: false,
    reports: false,
    automation: false,
    requests: false,
    customFields: false,
    steps: ["To do", "Doing", "Review", "Done"],
    approval: false,
    requireOwner: false,
    requireDate: false,
    wip: {},
    capacity: 40,
    fields: [],
  },
  tasks: [],
  cycles: [],
  deliveries: [],
  rules: [],
  views: [],
  events: [],
  notices: [],
  imports: [],
  templates: [],
  form: null,
});
const hash = (s) => createHash("sha256").update(s).digest("hex");
const text = (s, max = 5000) => {
  if (typeof s !== "string" || s.length > max)
    fail(400, `Use text up to ${max} characters.`);
  return s.trim();
};
const date = (s) => {
  s = text(s, 10);
  if (
    s &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(s) ||
      !Number.isFinite(Date.parse(s + "T00:00:00Z")) ||
      new Date(s + "T00:00:00Z").toISOString().slice(0, 10) !== s)
  )
    fail(400, "Choose a valid date.");
  return s;
};
const number = (n, max = 10000) => {
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > max)
    fail(400, "Choose a valid positive amount.");
  return n;
};
const unique = (a, max = 20) => {
  if (
    !Array.isArray(a) ||
    a.length > max ||
    a.some((v) => typeof v !== "string")
  )
    fail(400, "Choose valid items.");
  return [...new Set(a)];
};
async function load(db, id) {
  const row = await db.get(
    "SELECT data FROM project_planning WHERE project_id=?",
    id,
  );
  return row ? JSON.parse(row.data) : initial();
}
async function save(db, id, state) {
  state.revision++;
  state.events = state.events.slice(-1500);
  state.notices = state.notices.slice(-1000);
  if (Buffer.byteLength(JSON.stringify(state)) > 2_000_000)
    fail(
      400,
      "This task workspace is full. Export your work and remove unneeded archived tasks, or start another project.",
    );
  await db.run(
    "INSERT INTO project_planning(project_id,data) VALUES(?,?) ON CONFLICT(project_id) DO UPDATE SET data=excluded.data",
    id,
    JSON.stringify(state),
  );
}
function event(s, actor, type, task, extra = {}) {
  s.events.push({
    id: randomUUID(),
    time: Date.now(),
    actor,
    type,
    taskId: task?.id || "",
    title: task?.title || "",
    ...extra,
  });
}
// Owners and admins manage every task.
const isManager = (members, id) =>
  members.some((m) => m.id === id && m.manager);
// A small signal an open page checks to know whether tasks changed or a teammate wrote.
export async function taskPulse(db, project, owner) {
  const row = await db.get(
    "SELECT data FROM project_planning WHERE project_id=?",
    project.id,
  );
  if (!row) return { unread: 0, tasksVersion: 0 };
  const s = JSON.parse(row.data),
    tasksVersion = s.revision;
  if (!s.settings.enabled || s.settings.archived)
    return { unread: 0, tasksVersion };
  const manager = manages(await roleFor(db, project, owner)),
    ids = new Set(
      s.tasks.filter((t) => visible(t, owner, manager)).map((t) => t.id),
    );
  return {
    unread: s.notices.filter(
      (n) => n.recipient === owner && !n.read && ids.has(n.taskId),
    ).length,
    tasksVersion,
  };
}
function visible(t, owner, isOwner) {
  return (
    isOwner ||
    t.visibility === "team" ||
    t.assignee === owner ||
    t.creator === owner
  );
}
function find(s, id) {
  const t = s.tasks.find((t) => t.id === id);
  if (!t) fail(404, "Task not found.");
  return t;
}
function changed(t, body) {
  if (body.version !== t.version)
    fail(409, "This task changed. Refresh it before saving.");
}
function stale(s, body) {
  if (body.revision !== s.revision)
    fail(409, "Someone changed the tasks. Refresh and try again.");
}
function requireOwner(isOwner) {
  if (!isOwner) fail(403, "Only the owner or an admin can manage this tool.");
}
function active(s) {
  if (!s.settings.enabled)
    fail(409, "The owner or an admin needs to turn on Tasks first.");
  if (s.settings.archived)
    fail(
      409,
      "Tasks are paused. The owner or an admin can turn them on again.",
    );
}
function canUpdate(t, owner, isOwner, editing) {
  return (
    isOwner ||
    (editing &&
      !t.archived &&
      (t.creator === owner ||
        (t.assignee === owner && t.allowUpdates !== false)))
  );
}
// A member can link only to tasks they can see. Links to hidden tasks stay in place when they save.
function memberLinks(s, body, owner, current) {
  const seen = (id) => {
    const t = s.tasks.find((t) => t.id === id);
    return Boolean(t && visible(t, owner, false));
  };
  const next = { ...body };
  for (const key of ["blockedBy", "relatedIds"]) {
    if (body[key] === undefined) continue;
    const chosen = unique(body[key], 10);
    if (chosen.some((id) => !seen(id)))
      fail(400, "Link to tasks you can see in this project.");
    next[key] = [
      ...chosen,
      ...(current?.[key] || []).filter((id) => !seen(id)),
    ];
  }
  for (const key of ["parentId", "duplicateOf"]) {
    if (body[key] === undefined) continue;
    if (body[key] && !seen(body[key]))
      fail(400, "Link to tasks you can see in this project.");
    if (!body[key] && current?.[key] && !seen(current[key]))
      next[key] = current[key];
  }
  return next;
}
function customValues(input, settings) {
  const values = {};
  if (!input || typeof input !== "object" || Array.isArray(input))
    fail(400, "Enter valid custom details.");
  for (const f of settings.fields) {
    if (f.type === "calculated") continue;
    const v = input[f.id] ?? "";
    if (v === "") {
      values[f.id] = "";
      continue;
    }
    if (f.type === "number") values[f.id] = number(v);
    else if (f.type === "date") values[f.id] = date(v);
    else if (f.type === "choice") {
      if (!f.options.includes(v)) fail(400, "Choose a valid " + f.name);
      values[f.id] = v;
    } else values[f.id] = text(v, 300);
  }
  return values;
}
function calculated(t, settings) {
  const values = { ...t.custom };
  for (const f of settings.fields.filter((f) => f.type === "calculated")) {
    const a = values[f.left],
      b = values[f.right];
    values[f.id] =
      typeof a !== "number" || typeof b !== "number"
        ? ""
        : f.operation === "sum"
          ? a + b
          : f.operation === "difference"
            ? a - b
            : f.operation === "product"
              ? a * b
              : b === 0
                ? ""
                : a / b;
  }
  return values;
}
function taskInput(body, s, members, current) {
  const title = text(body.title ?? "", 140);
  if (!title) fail(400, "Give the task a name.");
  const t = {
    ...(current || {}),
    title,
    description: text(body.description ?? "", 5000),
    type: body.type || "Task",
    status: body.status || "To do",
    priority: body.priority || "Normal",
    assignee: body.assignee || "",
    due: date(body.due || ""),
    estimate: number(body.estimate ?? 0),
    effort: body.effort || "Not set",
    visibility: body.visibility || "team",
    allowUpdates: body.allowUpdates !== false,
    parentId: body.parentId || "",
    blockedBy: unique(body.blockedBy || [], 10),
    relatedIds: unique(body.relatedIds || [], 10),
    duplicateOf: body.duplicateOf || "",
    tags: unique(body.tags || [], 10).map((v) => text(v, 30)),
    area: text(body.area || "", 60),
    cycleId: body.cycleId || "",
    deliveryId: body.deliveryId || "",
    custom: customValues(body.custom || {}, s.settings),
  };
  if (
    !kinds.includes(t.type) ||
    !priorities.includes(t.priority) ||
    !s.settings.steps.includes(t.status) ||
    !["Not set", "Small", "Medium", "Large"].includes(t.effort) ||
    !["assigned", "team"].includes(t.visibility) ||
    (t.assignee && !members.some((p) => p.id === t.assignee))
  )
    fail(400, "Choose valid task details and a project member.");
  if (
    (t.cycleId && !s.cycles.some((c) => c.id === t.cycleId)) ||
    (t.deliveryId && !s.deliveries.some((c) => c.id === t.deliveryId))
  )
    fail(400, "Choose a work cycle or delivery from this project.");
  if (
    [...t.relatedIds, t.duplicateOf]
      .filter(Boolean)
      .some((id) => id === current?.id || !s.tasks.some((t) => t.id === id))
  )
    fail(
      400,
      "Link tasks from this project, without linking a task to itself.",
    );
  if (t.parentId && !s.tasks.some((p) => p.id === t.parentId && !p.archived))
    fail(400, "Choose an active parent task.");
  if (
    t.blockedBy.some((id) => !s.tasks.some((p) => p.id === id && !p.archived))
  )
    fail(400, "Choose dependencies from this project.");
  return t;
}
function noCycles(s, t, key) {
  const visited = new Set();
  function walk(id) {
    if (id === t.id)
      fail(400, "Tasks cannot depend on themselves or form a loop.");
    if (visited.has(id)) return;
    visited.add(id);
    const node = s.tasks.find((n) => n.id === id);
    if (node)
      for (const next of key === "blockedBy"
        ? node.blockedBy
        : [node[key]].filter(Boolean))
        walk(next);
  }
  for (const id of key === "blockedBy" ? t.blockedBy : [t[key]].filter(Boolean))
    walk(id);
}
function transition(s, t, before, approve, isOwner) {
  if (t.status === "Done" && before !== "Done") {
    if (t.blockedBy.some((id) => find(s, id).status !== "Done"))
      fail(409, "Finish the tasks this one is waiting for first.");
    if (t.checklist.some((c) => !c.done))
      fail(409, "Finish the checklist before marking this task Done.");
    if (s.settings.requireOwner && !t.assignee)
      fail(409, "Assign someone before marking this task Done.");
    if (s.settings.requireDate && !t.due)
      fail(409, "Set a due date before marking this task Done.");
    if (s.settings.approval && (!isOwner || approve !== true))
      fail(
        409,
        "Send this task to Review. The project owner must approve completion.",
      );
    t.completedAt = Date.now();
    t.help = null;
  } else if (t.status !== "Done") t.completedAt = null;
  if (t.status !== "To do" && !t.startedAt) t.startedAt = Date.now();
}
function notify(s, t, members, actor, kind, extra = []) {
  const recipients = new Set(
    [t.assignee, t.creator, ...t.watchers, ...extra].filter(Boolean),
  );
  for (const id of recipients)
    if (
      id !== actor &&
      members.some((m) => m.id === id) &&
      visible(t, id, isManager(members, id))
    )
      s.notices.push({
        id: randomUUID(),
        recipient: id,
        actor: members.some((m) => m.id === actor) ? actor : null,
        taskId: t.id,
        kind,
        time: Date.now(),
        read: false,
      });
}
function automate(s, t, members, trigger) {
  if (!s.settings.automation) return;
  for (const r of s.rules.filter(
    (r) =>
      r.enabled && r.trigger === trigger && (!r.when || r.when === t.status),
  )) {
    if (r.action === "priority") t.priority = r.value;
    if (r.action === "assign" && members.some((m) => m.id === r.value))
      t.assignee = r.value;
    if (r.action === "tag" && !t.tags.includes(r.value) && t.tags.length < 10)
      t.tags.push(r.value);
    event(s, "automatic", "rule_applied", t, { rule: r.name });
  }
}
function createTask(s, body, actor, members, { request = false } = {}) {
  if (s.tasks.length >= 500)
    fail(400, "This workspace supports 500 task cards.");
  let t = taskInput(
    request
      ? {
          title: body.title,
          description: body.description,
          type: "Request",
          visibility: "assigned",
        }
      : body,
    s,
    members,
  );
  t = {
    ...t,
    id: randomUUID(),
    number: Math.max(
      s.nextNumber || 1,
      s.tasks.reduce((n, t) => Math.max(n, t.number), 0) + 1,
    ),
    creator: actor,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    version: 0,
    checklist: [],
    comments: [],
    time: [],
    files: [],
    watchers: [],
    votes: [],
    help: null,
    archived: false,
    completedAt: null,
    startedAt: null,
  };
  noCycles(s, t, "parentId");
  noCycles(s, t, "blockedBy");
  noCycles(s, t, "duplicateOf");
  transition(s, t, "To do", body.approve, false);
  s.nextNumber = t.number + 1;
  s.tasks.push(t);
  automate(s, t, members, "created");
  event(s, actor, "created", t, { to: t.status });
  notify(s, t, members, actor, "assigned");
  return t;
}
async function membersFor(db, project) {
  const rows = await db.all(
    "SELECT m.owner, r.role FROM project_members m LEFT JOIN project_roles r ON r.owner=m.owner AND r.project_id=m.project_id WHERE m.project_id=? ORDER BY m.joined_at",
    project.id,
  );
  const people = [
    { id: project.owner, manager: true },
    ...rows
      .filter((r) => r.owner !== project.owner)
      .map((r) => ({ id: r.owner, manager: r.role === "admin" })),
  ];
  const list = [];
  for (const p of people)
    list.push({
      ...p,
      ...(await person(db, p.id)),
      short: (await teammate(db, p.id)).name,
    });
  return list;
}
function response(s, owner, role, editing, members) {
  const isOwner = manages(role);
  const tasks = s.tasks.filter((t) => visible(t, owner, isOwner)),
    ids = new Set(tasks.map((t) => t.id));
  return {
    revision: s.revision,
    settings: s.settings,
    me: owner,
    isOwner,
    role,
    editing,
    canAdd: editing,
    tasks: tasks.map((t) => ({
      ...t,
      help: t.help || null,
      canComment: isOwner || !t.archived,
      canEdit: isOwner || (editing && !t.archived && t.creator === owner),
      parentId: ids.has(t.parentId) ? t.parentId : "",
      blockedBy: t.blockedBy.filter((id) => ids.has(id)),
      relatedIds: (t.relatedIds || []).filter((id) => ids.has(id)),
      duplicateOf: ids.has(t.duplicateOf) ? t.duplicateOf : "",
      hasHiddenBlockers: t.blockedBy.some((id) => !ids.has(id)),
      custom: calculated(t, s.settings),
      canUpdate: canUpdate(t, owner, isOwner, editing),
      watchers: undefined,
      votes: undefined,
      watching: t.watchers.includes(owner),
      voteCount: t.votes.length,
      voted: t.votes.includes(owner),
    })),
    // Teammates see names. People with limited access see only the people on their tasks.
    members: (isOwner || role !== "custom"
      ? members
      : members.filter(
          (m) =>
            m.id === owner ||
            m.id === members[0].id ||
            tasks.some((t) => t.assignee === m.id || t.creator === m.id),
        )
    ).map((m) =>
      isOwner
        ? { id: m.id, name: m.name, email: m.email }
        : { id: m.id, name: m.short },
    ),
    cycles: s.settings.planning
      ? s.cycles.map((c) => (isOwner ? c : { ...c, summary: undefined }))
      : [],
    deliveries: s.settings.planning
      ? s.deliveries.map((c) => (isOwner ? c : { ...c, summary: undefined }))
      : [],
    rules: isOwner ? s.rules : [],
    views: s.views.filter((v) => v.owner === owner || v.shared),
    events: s.events.filter((e) => isOwner || (e.taskId && ids.has(e.taskId))),
    notices: s.notices.filter(
      (n) => n.recipient === owner && ids.has(n.taskId),
    ),
    form:
      isOwner && s.form
        ? { enabled: s.form.enabled, expires: s.form.expires }
        : null,
    templates: s.templates,
  };
}
async function publicForm(db, request, match, body, result) {
  const [, id, token] = match,
    project = await db.get("SELECT * FROM projects WHERE id=?", id);
  if (!project) fail(404, "Request form unavailable.");
  const s = await load(db, id);
  if (
    !s.settings.enabled ||
    !s.settings.requests ||
    s.settings.archived ||
    !s.form?.enabled ||
    s.form.expires < Date.now() ||
    s.form.hash !== hash(token)
  )
    fail(404, "Request form unavailable or expired.");
  if (request.method === "GET")
    return result({ name: JSON.parse(project.data).name });
  if (request.method !== "POST") fail(405, "Use the request form.");
  const address = process.env.VERCEL
      ? String(
          request.headers["x-vercel-forwarded-for"] ||
            request.socket?.remoteAddress ||
            "unknown",
        )
      : request.socket?.remoteAddress || "unknown",
    key = "task-form:" + hash(id + address),
    limit = await db.get("SELECT * FROM login_limits WHERE address=?", key);
  if (
    limit &&
    Number(limit.expires) > Date.now() &&
    Number(limit.attempts) >= 10
  )
    fail(429, "Too many requests. Please try again later.");
  await db.run(
    "INSERT INTO login_limits(address,attempts,expires) VALUES(?,?,?) ON CONFLICT(address) DO UPDATE SET attempts=excluded.attempts,expires=excluded.expires",
    key,
    limit && Number(limit.expires) > Date.now()
      ? Number(limit.attempts) + 1
      : 1,
    Date.now() + 3600000,
  );
  const email = text(body.email || "", 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    fail(400, "Enter a valid reply email.");
  const members = await membersFor(db, project),
    t = createTask(
      s,
      {
        title: body.title,
        description:
          text(body.description || "", 4500) + "\n\nReply email: " + email,
      },
      "external",
      members,
      { request: true },
    );
  s.notices.push({
    id: randomUUID(),
    recipient: project.owner,
    taskId: t.id,
    kind: "request",
    time: Date.now(),
    read: false,
  });
  await save(db, id, s);
  return result({ received: true }, 201);
}
export async function handlePlanning(db, request, path, body, auth) {
  if (path === "/api/account/work-search" && request.method === "GET") {
    const owner = await auth.googleAccount(db, request),
      q = text(
        new URL(request.url, "http://localhost").searchParams.get("q") || "",
        200,
      ).toLowerCase(),
      projects = await db.all(
        "SELECT * FROM projects WHERE owner=? OR id IN (SELECT project_id FROM project_members WHERE owner=?) ORDER BY created_at DESC LIMIT 50",
        owner,
        owner,
      ),
      results = [];
    for (const project of projects) {
      const manager = manages(await roleFor(db, project, owner));
      const state = await load(db, project.id);
      if (!state.settings.enabled || state.settings.archived) continue;
      for (const task of state.tasks.filter(
        (t) =>
          !t.archived &&
          visible(t, owner, manager) &&
          (!q ||
            [t.title, t.description, ...t.tags]
              .join(" ")
              .toLowerCase()
              .includes(q)),
      )) {
        results.push({
          id: task.id,
          title: task.title,
          status: task.status,
          due: task.due,
          projectId: project.id,
          project: JSON.parse(project.data).name,
          role: project.owner === owner ? "developer" : "mediator",
        });
        if (results.length >= 100) break;
      }
      if (results.length >= 100) break;
    }
    return auth.result({ results, limit: 100 });
  }
  const formMatch = path.match(
    /^\/api\/public-requests\/([a-f0-9-]+)\/([a-f0-9]{64})$/,
  );
  if (formMatch) return publicForm(db, request, formMatch, body, auth.result);
  const m = path.match(
    /^\/api\/workspaces\/([a-f0-9-]+)\/planning(?:\/(settings|tasks|cycles|deliveries|rules|views|notices|template|form|files))?(?:\/([a-f0-9-]+|import|bulk))?$/,
  );
  if (!m) return null;
  const [, id, action, target] = m,
    owner = await auth.googleAccount(db, request),
    project = await db.get("SELECT * FROM projects WHERE id=?", id),
    role = project && (await roleFor(db, project, owner));
  if (!role) fail(404, "Workspace not found.");
  const isOwner = manages(role),
    s = await load(db, id),
    method = request.method,
    members = await membersFor(db, project),
    editing = isOwner || (await canEditProject(db, project, owner, role));
  if (!action && method === "GET")
    return auth.result(response(s, owner, role, editing, members));
  if (action === "settings" && method === "PUT") {
    requireOwner(isOwner);
    stale(s, body);
    const v = body.settings;
    if (!v || typeof v !== "object") fail(400, "Choose project tools.");
    const next = { ...s.settings };
    for (const key of [
      "enabled",
      "planning",
      "reports",
      "automation",
      "requests",
      "customFields",
      "approval",
      "requireOwner",
      "requireDate",
      "archived",
    ])
      if (key in v) {
        if (typeof v[key] !== "boolean") fail(400, "Choose valid settings.");
        next[key] = v[key];
      }
    if (v.steps) {
      const steps = unique(v.steps, 8).map((v) => text(v, 30));
      if (
        new Set(steps).size !== v.steps.length ||
        steps.length < 3 ||
        steps[0] !== "To do" ||
        steps.at(-1) !== "Done" ||
        !steps.includes("Review") ||
        steps.some((v) => !v)
      )
        fail(400, "Keep To do, Review and Done, with unique step names.");
      if (s.tasks.some((t) => !steps.includes(t.status)))
        fail(409, "Move tasks out of a step before removing it.");
      next.steps = steps;
    }
    if (v.capacity !== undefined) next.capacity = number(v.capacity, 168);
    if (v.wip) {
      next.wip = {};
      for (const [key, value] of Object.entries(v.wip)) {
        if (!next.steps.includes(key) || !Number.isInteger(value))
          fail(400, "Choose a valid work limit.");
        next.wip[key] = number(value, 500);
      }
    }
    if (v.fields) {
      if (!Array.isArray(v.fields) || v.fields.length > 12)
        fail(400, "Use up to 12 custom fields.");
      const seen = new Set();
      next.fields = v.fields.map((f) => {
        if (!f || typeof f !== "object" || Array.isArray(f))
          fail(400, "Choose valid field details.");
        const name = text(f.name, 50);
        if (!name || seen.has(name.toLowerCase()))
          fail(400, "Use unique field names.");
        seen.add(name.toLowerCase());
        const existing = s.settings.fields.find((x) => x.id === f.id);
        if (f.id && !existing) fail(400, "Unknown custom field.");
        if (existing && existing.type !== f.type)
          fail(400, "Keep existing field types to preserve saved values.");
        if (
          !["text", "number", "date", "choice", "calculated"].includes(f.type)
        )
          fail(400, "Choose a valid field type.");
        const field = { id: existing?.id || randomUUID(), name, type: f.type };
        if (f.type === "choice") {
          field.options = unique(f.options || [], 12).map((v) => text(v, 50));
          if (!field.options.length) fail(400, "Add choices.");
          if (
            existing &&
            s.tasks.some(
              (t) =>
                t.custom[field.id] &&
                !field.options.includes(t.custom[field.id]),
            )
          )
            fail(409, "A removed choice is still used by a task.");
        }
        if (f.type === "calculated") {
          if (!["sum", "difference", "product", "ratio"].includes(f.operation))
            fail(400, "Choose a calculation.");
          Object.assign(field, {
            operation: f.operation,
            left: f.left,
            right: f.right,
          });
        }
        return field;
      });
      for (const f of next.fields.filter((f) => f.type === "calculated"))
        if (
          ![f.left, f.right].every((id) =>
            next.fields.some((x) => x.id === id && x.type === "number"),
          )
        )
          fail(400, "Calculations need two number fields.");
      if (
        s.settings.fields.some(
          (f) =>
            !next.fields.some((x) => x.id === f.id) &&
            s.tasks.some(
              (t) => t.custom[f.id] !== undefined && t.custom[f.id] !== "",
            ),
        )
      )
        fail(409, "Export or clear field values before removing a used field.");
    }
    s.settings = next;
    event(s, owner, "tools_changed", null);
    await save(db, id, s);
    return auth.result({ saved: true });
  }
  active(s);
  if (action === "tasks" && method === "POST" && !target) {
    // Members add tasks directly. Viewers can send a request when the owner allows it.
    if (!editing && !s.settings.requests)
      fail(403, "Ask the owner to make you a Member so you can add tasks.");
    const t = createTask(
      s,
      isOwner || !editing ? body : memberLinks(s, body, owner),
      owner,
      members,
      { request: !editing },
    );
    await save(db, id, s);
    return auth.result({ id: t.id }, 201);
  }
  if (action === "tasks" && target === "import" && method === "POST") {
    requireOwner(isOwner);
    if (
      typeof body.batchId !== "string" ||
      !/^[a-f0-9-]{36}$/.test(body.batchId) ||
      !Array.isArray(body.tasks) ||
      !body.tasks.length ||
      body.tasks.length > 100
    )
      fail(400, "Import up to 100 task rows.");
    const fingerprint = hash(JSON.stringify(body.tasks)),
      existing = s.imports.find((v) => v.id === body.batchId);
    if (existing) {
      if (existing.hash !== fingerprint)
        fail(409, "This import batch was used for different rows.");
      return auth.result({ idempotent: true });
    }
    stale(s, body);
    for (const t of body.tasks) createTask(s, t, owner, members);
    s.imports = [...s.imports, { id: body.batchId, hash: fingerprint }].slice(
      -50,
    );
    await save(db, id, s);
    return auth.result({ added: body.tasks.length });
  }
  if (action === "tasks" && target === "bulk" && method === "POST") {
    requireOwner(isOwner);
    stale(s, body);
    const ids = unique(body.ids || [], 100);
    if (!ids.length) fail(400, "Select at least one task.");
    if (
      (body.status !== undefined && !s.settings.steps.includes(body.status)) ||
      (body.priority !== undefined && !priorities.includes(body.priority)) ||
      (body.assignee !== undefined &&
        body.assignee &&
        !members.some((m) => m.id === body.assignee)) ||
      (body.archived !== undefined && typeof body.archived !== "boolean")
    )
      fail(400, "Choose valid bulk changes.");
    if (
      body.archived === true &&
      s.tasks.some(
        (t) =>
          !t.archived &&
          !ids.includes(t.id) &&
          t.blockedBy.some((id) => ids.includes(id)),
      )
    )
      fail(
        409,
        "Other active tasks depend on a selected task. Remove those dependencies first.",
      );
    for (const id of ids) {
      const t = find(s, id),
        before = t.status;
      for (const key of ["status", "priority", "assignee", "archived"])
        if (body[key] !== undefined) t[key] = body[key];
      transition(s, t, before, false, isOwner);
      if (t.status !== before) automate(s, t, members, "moved");
      t.version++;
      t.updatedAt = Date.now();
      event(s, owner, "bulk_updated", t, { from: before, to: t.status });
      notify(s, t, members, owner, "updated");
    }
    await save(db, project.id, s);
    return auth.result({ updated: ids.length });
  }
  if (action === "tasks" && target) {
    const t = find(s, target);
    if (!visible(t, owner, isOwner)) fail(404, "Task not found.");
    if (method === "DELETE") {
      requireOwner(isOwner);
      changed(t, body);
      if (!t.archived)
        fail(409, "Archive the task before removing it permanently.");
      if (body.confirmationNumber !== t.number)
        fail(400, "Enter the task number to confirm removal.");
      if (
        s.tasks.some(
          (other) =>
            other.id !== t.id &&
            (other.parentId === t.id ||
              other.blockedBy.includes(t.id) ||
              other.duplicateOf === t.id ||
              (other.relatedIds || []).includes(t.id)),
        )
      )
        fail(409, "Remove links to this task before deleting it.");
      s.tasks = s.tasks.filter((task) => task.id !== t.id);
      s.notices = s.notices.filter((notice) => notice.taskId !== t.id);
      event(s, owner, "task_removed", t);
      await save(db, id, s);
      return auth.result({ deleted: true });
    }
    if (method === "PATCH") {
      const operation = body.action || "edit",
        before = t.status;
      // These only add to a task, so they cannot overwrite someone else's change.
      if (!["watch", "vote", "comment", "help"].includes(operation))
        changed(t, body);
      if (["watch", "vote"].includes(operation)) {
        const key = operation === "watch" ? "watchers" : "votes";
        t[key] = t[key].includes(owner)
          ? t[key].filter((v) => v !== owner)
          : [...t[key], owner];
      } else if (operation === "comment") {
        if (t.archived && !isOwner)
          fail(409, "This task is archived. Reopen it to comment.");
        const message = text(body.message, 2000);
        if (!message) fail(400, "Write a comment.");
        if (t.comments.length >= 100)
          fail(400, "This task has reached its comment limit.");
        const mentions = unique(body.mentions || [], 10);
        if (
          mentions.some(
            (id) =>
              !members.some((p) => p.id === id) ||
              !visible(t, id, isManager(members, id)),
          )
        )
          fail(400, "Notify people who can view this task.");
        t.comments.push({
          id: randomUUID(),
          actor: owner,
          message,
          mentions,
          time: Date.now(),
        });
        notify(s, t, members, owner, "comment", mentions);
      } else if (operation === "help") {
        if (typeof body.needed !== "boolean")
          fail(400, "Choose whether this task needs help.");
        if (!canUpdate(t, owner, isOwner, editing) && t.assignee !== owner)
          fail(
            403,
            "Only the person doing this task, its creator or an admin can ask for help on it.",
          );
        if (body.needed && (t.status === "Done" || t.archived))
          fail(409, "This task is already finished.");
        t.help = body.needed
          ? {
              by: owner,
              message: text(body.message || "", 300),
              time: Date.now(),
            }
          : null;
        // Everyone who can see the task hears about it.
        if (body.needed)
          notify(
            s,
            t,
            members,
            owner,
            "help",
            members.map((m) => m.id),
          );
      } else if (operation === "time") {
        if (!canUpdate(t, owner, isOwner, editing))
          fail(403, "Editing permission is required to log time.");
        const hours = number(body.hours, 24);
        if (!hours || t.time.length >= 200)
          fail(400, "Enter time between 0 and 24 hours.");
        t.time.push({
          id: randomUUID(),
          actor: owner,
          hours,
          note: text(body.note || "", 300),
          date: date(body.date || new Date().toISOString().slice(0, 10)),
        });
      } else if (operation === "check") {
        if (!canUpdate(t, owner, isOwner, editing))
          fail(403, "Editing permission is required.");
        const item = t.checklist.find((c) => c.id === body.itemId);
        if (!item || typeof body.done !== "boolean")
          fail(400, "Choose a checklist item.");
        item.done = body.done;
      } else if (operation === "status" || operation === "approve") {
        if (!canUpdate(t, owner, isOwner, editing))
          fail(
            403,
            "Only the owner or an assigned member with editing permission can update this task.",
          );
        if (!s.settings.steps.includes(body.status))
          fail(400, "Choose a valid work step.");
        if (operation === "approve") requireOwner(isOwner);
        t.status = body.status;
        transition(s, t, before, operation === "approve", isOwner);
      } else if (operation === "edit") {
        if (!isOwner && !(editing && !t.archived && t.creator === owner))
          fail(403, "Only the person who added this task or an admin can edit it.");
        const next = taskInput(
          { ...t, ...(isOwner ? body : memberLinks(s, body, owner, t)) },
          s,
          members,
          t,
        );
        Object.assign(t, next);
        if (body.checklist !== undefined) {
          if (!Array.isArray(body.checklist) || body.checklist.length > 30)
            fail(400, "Use up to 30 checklist steps.");
          t.checklist = body.checklist.map((c) => {
            const old = t.checklist.find((x) => x.id === c.id);
            if (c.id && !old) fail(400, "Unknown checklist item.");
            return {
              id: old?.id || randomUUID(),
              title: text(c.title, 160),
              done: old?.done || false,
            };
          });
          if (t.checklist.some((c) => !c.title))
            fail(400, "Name every checklist step.");
        }
        noCycles(s, t, "parentId");
        noCycles(s, t, "blockedBy");
        noCycles(s, t, "duplicateOf");
        transition(s, t, before, false, isOwner);
      } else if (operation === "archive") {
        if (!isOwner && !(editing && t.creator === owner))
          fail(403, "Only the person who added this task or an admin can archive it.");
        if (typeof body.archived !== "boolean")
          fail(400, "Choose archive or reopen.");
        if (
          body.archived &&
          s.tasks.some(
            (other) =>
              !other.archived &&
              other.id !== t.id &&
              other.blockedBy.includes(t.id),
          )
        )
          fail(
            409,
            "Remove this task from active dependencies before archiving it.",
          );
        t.archived = body.archived;
      } else fail(400, "Choose a valid task action.");
      if (t.status !== before) automate(s, t, members, "moved");
      t.updatedAt = Date.now();
      t.version++;
      event(s, owner, operation, t, { from: before, to: t.status });
      if (!["watch", "vote", "comment", "help"].includes(operation))
        notify(s, t, members, owner, "updated");
      await save(db, id, s);
      return auth.result({ saved: true });
    }
    fail(405, "Use a task action.");
  }
  if (["cycles", "deliveries"].includes(action)) {
    requireOwner(isOwner);
    if (!s.settings.planning) fail(409, "Enable Planning in Project tools.");
    stale(s, body);
    const list = s[action];
    if (method === "POST" && !target) {
      if (list.length >= 30) fail(400, "Use up to 30 plans of each kind.");
      const name = text(body.name, 100),
        start = date(body.start || ""),
        end = date(body.end || "");
      if (!name || (start && end && end < start))
        fail(400, "Choose a name and valid dates.");
      list.push({
        id: randomUUID(),
        name,
        start,
        end,
        state: "planned",
        createdAt: Date.now(),
      });
    } else if (method === "PATCH" && target) {
      const item = list.find((x) => x.id === target);
      if (!item) fail(404, "Plan not found.");
      if (!["planned", "active", "finished"].includes(body.state))
        fail(400, "Choose planned, active or finished.");
      item.state = body.state;
      if (body.state === "finished") {
        const tasks = s.tasks.filter(
          (t) =>
            (action === "cycles" ? t.cycleId : t.deliveryId) === item.id &&
            !t.archived,
        );
        item.finishedAt = Date.now();
        item.summary = {
          done: tasks.filter((t) => t.status === "Done").length,
          total: tasks.length,
          hours: tasks.reduce((n, t) => n + t.estimate, 0),
        };
      }
    } else fail(405, "Choose a plan action.");
    event(s, owner, action, null);
    await save(db, id, s);
    return auth.result({ saved: true });
  }
  if (action === "rules") {
    requireOwner(isOwner);
    if (!s.settings.automation) fail(409, "Enable Rules in Project tools.");
    stale(s, body);
    if (method === "POST" && !target) {
      if (s.rules.length >= 20) fail(400, "Use up to 20 rules.");
      const r = {
        id: randomUUID(),
        name: text(body.name, 80),
        trigger: body.trigger,
        when: body.when || "",
        action: body.action,
        value: body.value,
        enabled: true,
      };
      if (
        !r.name ||
        !["created", "moved"].includes(r.trigger) ||
        (r.when && !s.settings.steps.includes(r.when)) ||
        !["priority", "assign", "tag"].includes(r.action) ||
        (r.action === "priority" && !priorities.includes(r.value)) ||
        (r.action === "assign" && !members.some((m) => m.id === r.value))
      )
        fail(400, "Choose a valid rule.");
      r.value = text(r.value, r.action === "tag" ? 30 : 100);
      if (!r.value) fail(400, "Add a rule value.");
      s.rules.push(r);
    } else if (method === "DELETE" && target)
      s.rules = s.rules.filter((r) => r.id !== target);
    else fail(405, "Choose a rule action.");
    event(s, owner, "rules_changed", null);
    await save(db, id, s);
    return auth.result({ saved: true });
  }
  if (action === "views") {
    stale(s, body);
    if (method === "POST" && !target) {
      if (s.views.filter((v) => v.owner === owner).length >= 12)
        fail(400, "Use up to 12 saved views.");
      const filters = {};
      for (const key of [
        "search",
        "status",
        "assignee",
        "priority",
        "type",
        "tag",
        "cycleId",
        "deliveryId",
        "parentId",
        "queue",
        "archived",
      ])
        if (body.filters?.[key] !== undefined)
          filters[key] = text(body.filters[key], 200);
      const name = text(body.name, 60);
      if (!name) fail(400, "Name this view.");
      s.views.push({
        id: randomUUID(),
        owner,
        name,
        filters,
        shared: isOwner && body.shared === true,
      });
    } else if (method === "DELETE" && target) {
      const v = s.views.find((v) => v.id === target);
      if (!v || (v.owner !== owner && !isOwner))
        fail(403, "You cannot remove this saved view.");
      s.views = s.views.filter((v) => v.id !== target);
    } else fail(405, "Choose a saved view action.");
    await save(db, id, s);
    return auth.result({ saved: true });
  }
  if (action === "notices" && method === "POST" && !target) {
    for (const notice of s.notices)
      if (
        notice.recipient === owner &&
        (!body.taskId || notice.taskId === body.taskId)
      )
        notice.read = true;
    await save(db, id, s);
    return auth.result({ saved: true });
  }
  if (action === "notices" && method === "POST") {
    const notice = s.notices.find(
      (n) => n.id === target && n.recipient === owner,
    );
    if (!notice) fail(404, "Notification not found.");
    notice.read = true;
    await save(db, id, s);
    return auth.result({ saved: true });
  }
  if (action === "template" && method === "POST") {
    requireOwner(isOwner);
    stale(s, body);
    const samples = {
      website: [
        "Confirm the project brief",
        "Create the page designs",
        "Build and review the website",
      ],
      software: [
        "Confirm the requirements",
        "Build the first feature",
        "Test and prepare delivery",
      ],
      requests: [
        "Review incoming requests",
        "Assign the next action",
        "Confirm the request is resolved",
      ],
    };
    if (!samples[body.template]) fail(400, "Choose a project starter.");
    if (s.templates.includes(body.template))
      fail(409, "This starter has already been added.");
    const goal = createTask(
      s,
      {
        title: {
          website: "Website delivery",
          software: "Software delivery",
          requests: "Customer requests",
        }[body.template],
        type: "Goal",
      },
      owner,
      members,
    );
    for (const title of samples[body.template])
      createTask(s, { title, parentId: goal.id }, owner, members);
    s.templates.push(body.template);
    await save(db, id, s);
    return auth.result({ saved: true });
  }
  if (action === "form" && method === "POST") {
    requireOwner(isOwner);
    stale(s, body);
    if (!s.settings.requests)
      fail(409, "Enable Work requests in Project tools.");
    if (body.enabled === false) {
      if (s.form) s.form.enabled = false;
      await save(db, id, s);
      return auth.result({ saved: true });
    }
    const token = randomBytes(32).toString("hex");
    s.form = {
      hash: hash(token),
      enabled: true,
      expires: Date.now() + 7 * 86400000,
    };
    event(s, owner, "request_link_created", null);
    await save(db, id, s);
    return auth.result({ token, expires: s.form.expires });
  }
  if (action === "files") {
    const task = find(
      s,
      method === "POST"
        ? body.taskId
        : new URL(request.url, "http://localhost").searchParams.get("task"),
    );
    if (!visible(task, owner, isOwner)) fail(404, "Task not found.");
    if (method === "POST") {
      if (!canUpdate(task, owner, isOwner, editing))
        fail(403, "Editing permission is required to attach files.");
      changed(task, body);
      if (task.files.length >= 8) fail(400, "Use up to 8 files per task.");
      const allowed = [
        "application/pdf",
        "image/png",
        "image/jpeg",
        "text/plain",
        "text/csv",
      ];
      if (
        !allowed.includes(body.mime) ||
        typeof body.base64 !== "string" ||
        body.base64.length > 2796204
      )
        fail(400, "Choose a PDF, PNG, JPG, TXT or CSV under 2 MB.");
      const bytes = Buffer.from(body.base64, "base64"),
        filename = text(body.filename, 180);
      if (!filename || !bytes.length || bytes.length > 2097152)
        fail(400, "Choose a file under 2 MB.");
      if (
        (body.mime === "application/pdf" &&
          bytes.subarray(0, 5).toString() !== "%PDF-") ||
        (body.mime === "image/png" &&
          bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") ||
        (body.mime === "image/jpeg" &&
          bytes.subarray(0, 3).toString("hex") !== "ffd8ff")
      )
        fail(400, "The file does not match its format.");
      const file = await saveSource(db, request, project, {
        filename,
        mime: body.mime,
        bytes,
        size: bytes.length,
        digest: hash(bytes),
      });
      task.files.push({ id: file.id, name: file.filename, size: file.size });
      task.version++;
      task.updatedAt = Date.now();
      event(s, owner, "file_added", task);
      await save(db, id, s);
      return auth.result({ saved: true });
    }
    if (method === "GET" && target && task.files.some((f) => f.id === target)) {
      const file = await db.get(
        "SELECT * FROM workspace_sources WHERE id=? AND project_id=?",
        target,
        id,
      );
      if (!file) fail(404, "File unavailable.");
      let bytes;
      if (file.location.startsWith("https://")) {
        const data = await get(file.location, {
          access: "private",
          useCache: false,
        });
        if (!data) fail(404, "File unavailable.");
        bytes = Buffer.from(await new Response(data.stream).arrayBuffer());
      } else bytes = await readFile(file.location);
      return auth.result({
        filename: file.filename,
        mime: file.mime,
        base64: bytes.toString("base64"),
      });
    }
  }
  fail(405, "This project tool action is unavailable.");
}
