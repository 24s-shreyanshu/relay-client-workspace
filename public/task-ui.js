import { dueLabel, isLate, showDate, showTime } from "/dates.js";
const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const day = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const hours = (t) => t.time.reduce((n, l) => n + l.hours, 0);
export async function mountTasks(root, ctx, start = {}) {
  const e = ctx.escape,
    { api, openDialog, notify } = ctx,
    project = ctx.project(),
    base = "workspaces/" + project.id + "/planning";
  let data,
    tab = matchMedia("(max-width:700px)").matches ? "list" : "board",
    filter = {},
    selected = new Set(),
    month = new Date().getMonth(),
    year = new Date().getFullYear(),
    group = "none",
    chartOpen = false,
    filtersOpen = false;
  const active = () => root.isConnected && ctx.project()?.id === project.id;
  const member = (id) =>
    data.members.find((p) => p.id === id)?.name ||
    (id ? "Project member" : "Nobody yet");
  const b = (label, action, id = "", primary = false) =>
    `<button type="button" class="button ${primary ? "primary" : "secondary"}" data-task-action="${action}" data-id="${e(id)}">${label}</button>`;
  const options = (values, current) =>
    values
      .map(
        ([id, label]) =>
          `<option value="${e(id)}" ${id === current ? "selected" : ""}>${e(label)}</option>`,
      )
      .join("");
  const select = (name, label, values, current = "", extra = "") =>
    `<label class="field" for="task-${name}">${label}</label><select class="input" name="${name}" id="task-${name}" ${extra}>${options(values, current)}</select>`;
  const input = (name, label, value = "", type = "text", extra = "") =>
    `<label class="field" for="task-${name}">${label}</label><input class="input" id="task-${name}" name="${name}" type="${type}" value="${e(value)}" ${extra}>`;
  const field = (form, name) => form.elements.namedItem(name)?.value || "";
  const lists = () => {
    const q = (filter.search || "").toLowerCase(),
      today = day(Date.now());
    return data.tasks.filter(
      (t) =>
        Boolean(t.archived) === (filter.archived === "yes") &&
        (!filter.help || Boolean(t.help)) &&
        (!filter.queue || (t.status === "To do" && !t.cycleId)) &&
        (!filter.status || t.status === filter.status) &&
        (!filter.assignee ||
          t.assignee ===
            (filter.assignee === "me" ? data.me : filter.assignee)) &&
        (!filter.priority || t.priority === filter.priority) &&
        (!filter.type || t.type === filter.type) &&
        (!filter.tag || t.tags.includes(filter.tag)) &&
        (!filter.cycleId || t.cycleId === filter.cycleId) &&
        (!filter.deliveryId || t.deliveryId === filter.deliveryId) &&
        (!filter.parentId || t.parentId === filter.parentId) &&
        (!q ||
          ((!/\bmy\b/.test(q) || t.assignee === data.me) &&
            (!/\boverdue\b/.test(q) ||
              (t.due && t.due < today && t.status !== "Done")) &&
            (!/\bdue today\b/.test(q) || t.due === today) &&
            (!/\burgent\b/.test(q) || t.priority === "Urgent") &&
            q
              .replace(/\bdue today\b|\b(my|overdue|urgent|tasks?|work)\b/g, "")
              .trim()
              .split(/\s+/)
              .filter(Boolean)
              .every((word) =>
                [t.title, t.description, t.type, ...t.tags]
                  .join(" ")
                  .toLowerCase()
                  .includes(word),
              ))),
    );
  };
  async function load() {
    const next = await api(base);
    if (!active()) return;
    data = next;
    selected = new Set(
      [...selected].filter((id) => data.tasks.some((t) => t.id === id)),
    );
    paint();
  }
  async function act(action, body = {}, id = "") {
    await api(
      base + "/" + action + (id ? "/" + id : ""),
      action === "settings" ? "PUT" : "POST",
      body,
    );
    await load();
  }
  async function patch(t, body) {
    await api(base + "/tasks/" + t.id, "PATCH", {
      version: t.version,
      ...body,
    });
    await load();
  }
  const guard =
    (fn) =>
    async (...args) => {
      const button = args[0]?.currentTarget,
        focusId = args[0]?.type === "change" ? args[0]?.target?.id : null,
        local = args[0]?.target && root.contains(args[0].target);
      if (local) {
        root.inert = true;
        root.setAttribute("aria-busy", "true");
      }
      if (button?.tagName === "BUTTON") button.disabled = true;
      try {
        await fn(...args);
      } catch (error) {
        if (active()) {
          notify(error.message);
          if (
            args[0]?.target?.matches(
              "[data-task-status],[data-task-setting],[data-task-plan]",
            )
          )
            await load();
        }
      } finally {
        if (local) {
          root.inert = false;
          root.removeAttribute("aria-busy");
          if (focusId)
            root
              .querySelector("#" + CSS.escape(focusId))
              ?.focus({ preventScroll: true });
        }
        if (button?.isConnected && button.tagName === "BUTTON")
          button.disabled = false;
      }
    };
  const enabled = (key) => data.settings[key];
  function paint() {
    if (!active()) return;
    if (!enabled("enabled")) {
      root.innerHTML = `<section class="task-welcome"><h2>One list for the whole team</h2><p>Add what needs doing and choose who does it. Everyone sees the progress, can comment, and can ask for help.</p>${data.isOwner ? `<label class="field" for="task-starter">Start with</label><select class="input" id="task-starter"><option value="">An empty list</option><option value="website">Website delivery</option><option value="software">Software delivery</option><option value="requests">Customer requests</option></select>${b("Turn on tasks", "enable", "", true)}` : "<p>Ask the owner to turn on tasks.</p>"}</section>`;
      bind();
      return;
    }
    if (data.settings.archived && tab !== "tools") {
      root.innerHTML = `<section class="workflow-panel"><h2>Tasks are paused</h2><p>Your tasks are saved. The owner or an admin can turn them on again.</p>${data.isOwner ? b("Turn on tasks", "reopen") : ""}</section>`;
      bind();
      return;
    }
    const rows = lists(),
      helpCount = data.tasks.filter((t) => t.help && !t.archived).length,
      quick = filter.help ? "help" : filter.assignee === "me" ? "mine" : "all",
      tabs = [
        ["board", "Board"],
        ["list", "List"],
        ["calendar", "Calendar"],
        ...(enabled("planning") ? [["planning", "Plans"]] : []),
        ...(enabled("reports") ? [["reports", "Progress"]] : []),
      ];
    if (
      !tabs.some((t) => t[0] === tab) &&
      !["timeline", "tools", "notices", "history"].includes(tab)
    )
      tab = "board";
    root.innerHTML = `<div class="task-toolbar"><div class="task-tabs" role="group" aria-label="Task views">${tabs.map(([id, label]) => `<button type="button" data-task-tab="${id}" aria-pressed="${tab === id}">${label}</button>`).join("")}</div><div class="task-toolbar-actions">${data.canAdd ? b("+ Add task", "new", "", true) : enabled("requests") ? b("Send a request", "request", "", true) : ""}<details class="task-more"><summary class="button secondary">More</summary><div class="task-more-items">${b("Updates" + (data.notices.some((n) => !n.read) ? " · New" : ""), "notices")}${b("Not started yet", "queue")}${b("Timeline", "timeline")}${b("Task history", "history")}${b("Search all projects", "cross-search")}${b("Save this view", "save-view")}${b("Export tasks", "export")}${data.isOwner ? b("Import tasks", "import") + b("Task settings", "tools") : ""}</div></details></div></div>
  ${
    ["tools", "notices", "history"].includes(tab)
      ? ""
      : `<div class="task-search"><label class="search"><input type="search" id="task-search" aria-label="Search tasks" placeholder="Search tasks" value="${e(filter.search || "")}"></label><div class="chips" role="group" aria-label="Show">${[["all", "All"], ["mine", "My tasks"], ["help", "Needs help" + (helpCount ? " (" + helpCount + ")" : "")]].map(([key, label]) => `<button type="button" data-task-action="quick" data-id="${key}" aria-pressed="${quick === key}">${label}</button>`).join("")}</div><details class="task-filters" ${filtersOpen ? "open" : ""}><summary class="button secondary">Filter${Object.keys(filter).some((k) => filter[k] && !["help", "search", "assignee"].includes(k)) ? " · On" : ""}</summary><div class="task-filter-grid">${select("filter-status", "Step", [["", "All steps"], ...data.settings.steps.map((s) => [s, s])], filter.status)}${select("filter-assignee", "Assigned to", [["", "Everyone"], ["me", "Me"], ...data.members.filter((m) => m.id !== data.me).map((m) => [m.id, m.name])], filter.assignee)}${select("filter-priority", "Priority", [["", "All priorities"], ...["Low", "Normal", "High", "Urgent"].map((s) => [s, s])], filter.priority)}${select("filter-type", "Work kind", [["", "All kinds"], ...["Goal", "Feature", "Task", "Fix", "Request", "Step"].map((s) => [s, s])], filter.type)}${enabled("planning") ? select("filter-cycleId", "Work cycle", [["", "All cycles"], ...data.cycles.map((c) => [c.id, c.name])], filter.cycleId) + select("filter-deliveryId", "Delivery", [["", "All deliveries"], ...data.deliveries.map((c) => [c.id, c.name])], filter.deliveryId) : ""}${select(
          "filter-archived",
          "Show",
          [
            ["", "Active tasks"],
            ["yes", "Archived tasks"],
          ],
          filter.archived,
        )}${b("Clear filters", "clear")}</div></details>${data.views.length ? `<select class="input task-saved" id="task-saved" aria-label="Saved views"><option value="">Saved views</option>${data.views.map((v) => `<option value="${v.id}">${e(v.name)}</option>`).join("")}</select>` : ""}${filter.queue ? `<span class="workflow-badge">Not started yet</span>${b("Show all", "clear")}` : ""}</div>`
  }
  ${selected.size && data.isOwner ? `<div class="task-bulk">${selected.size} selected ${b("Change selected tasks", "bulk")}${b("Clear selection", "unselect")}</div>` : ""}
  <div id="task-view">${tab === "board" ? board(rows) : tab === "list" ? list(rows) : tab === "calendar" ? calendar(rows) : tab === "timeline" ? timeline(rows) : tab === "planning" ? plans() : tab === "reports" ? reports(rows) : tab === "tools" ? tools() : tab === "history" ? history() : notices()}</div>`;
    bind();
    if (tab === "reports") {
      const choice = chartChoices();
      root
        .querySelectorAll(".task-report-grid>section")
        .forEach(
          (section, i) => (section.hidden = !choice.includes(chartNames[i][0])),
        );
    }
  }
  function card(t) {
    const blocked =
      t.hasHiddenBlockers ||
      t.blockedBy.some(
        (id) => data.tasks.find((d) => d.id === id)?.status !== "Done",
      );
    return `<article class="task-card ${t.help ? "needs-help" : ""}" data-task-card="${t.id}" ${t.canUpdate && !t.archived ? 'draggable="true"' : ""}><div class="task-card-top"><span>#${t.number}${t.type === "Task" ? "" : " · " + e(t.type)}${t.visibility === "team" ? "" : " · Private"}</span>${data.isOwner ? `<input type="checkbox" data-task-select="${t.id}" aria-label="Select ${e(t.title)}" ${selected.has(t.id) ? "checked" : ""}>` : ""}</div><button class="task-title" data-task-action="detail" data-id="${t.id}">${e(t.title)}</button>${t.help ? `<p class="help-flag">Needs help${t.help.message ? ": " + e(t.help.message) : ""}</p>` : ""}<div class="task-card-meta">${t.priority === "Normal" ? "" : `<span class="task-priority ${t.priority.toLowerCase()}">${e(t.priority)}</span>`}${blocked ? '<span class="task-blocked">Waiting for another task</span>' : ""}${t.due && t.status !== "Done" ? `<time datetime="${t.due}" class="${isLate(t.due) ? "task-overdue" : ""}">${e(dueLabel(t.due))}</time>` : ""}</div><small>${e(member(t.assignee))}${t.comments.length ? ` · ${t.comments.length} ${t.comments.length === 1 ? "comment" : "comments"}` : ""}</small>${
      t.canUpdate && !t.archived
        ? `<select class="input task-step" data-task-status="${t.id}" aria-label="Step for ${e(t.title)}">${options(
            data.settings.steps.map((s) => [s, s]),
            t.status,
          )}</select>`
        : ""
    }</article>`;
  }
  function board(rows) {
    const groups =
      group === "person"
        ? [...new Set(rows.map((t) => t.assignee))].map((id) => [
            id,
            member(id),
          ])
        : group === "type"
          ? [...new Set(rows.map((t) => t.type))].map((id) => [id, id])
          : [["all", ""]];
    return `<div class="task-view-heading"><p>${rows.length} ${rows.length === 1 ? "task" : "tasks"}.${rows.some((t) => t.canUpdate && !t.archived) ? " Drag a card to move it." : ""}</p><label>Group by <select id="task-group"><option value="none" ${group === "none" ? "selected" : ""}>Nothing</option><option value="person" ${group === "person" ? "selected" : ""}>Person</option><option value="type" ${group === "type" ? "selected" : ""}>Kind of work</option></select></label></div>${
      groups
        .map(
          ([id, name]) =>
            `<section class="task-lane">${name ? `<h2>${e(name)}</h2>` : ""}<div class="task-board" style="--step-count:${data.settings.steps.length}">${data.settings.steps
              .map((step) => {
                const tasks = rows.filter(
                    (t) =>
                      t.status === step &&
                      (group === "none" ||
                        (group === "person" ? t.assignee : t.type) === id),
                  ),
                  limit = data.settings.wip[step],
                  over =
                    limit &&
                    rows.filter((t) => t.status === step).length > limit;
                return `<section class="task-column" data-task-drop="${e(step)}"><header><h3>${e(step)}</h3><span>${tasks.length}</span></header>${over ? `<p class="task-limit">Above the ${limit}-task work limit</p>` : ""}${tasks.map(card).join("") || '<p class="task-empty">Nothing here yet.</p>'}</section>`;
              })
              .join("")}</div></section>`,
        )
        .join("") || '<p class="task-empty">No tasks match this view.</p>'
    }`;
  }
  function list(rows) {
    return `<div class="task-list-scroll"><table class="task-list"><thead><tr>${data.isOwner ? "<th>Select</th>" : ""}<th>Task</th><th>Step</th><th>Who</th><th>Due</th><th>Priority</th><th>Hours planned / spent</th>${enabled("customFields") ? data.settings.fields.map((f) => `<th>${e(f.name)}</th>`).join("") : ""}</tr></thead><tbody>${rows.map((t) => `<tr>${data.isOwner ? `<td><input type="checkbox" data-task-select="${t.id}" aria-label="Select ${e(t.title)}" ${selected.has(t.id) ? "checked" : ""}></td>` : ""}<td><button class="task-title" data-task-action="detail" data-id="${t.id}">#${t.number} ${e(t.title)}</button><small>${t.help ? '<span class="help-flag">Needs help</span> ' : ""}${e(t.type)}${t.parentId ? " · Part of " + e(data.tasks.find((p) => p.id === t.parentId)?.title) : ""}</small></td><td>${e(t.status)}</td><td>${e(member(t.assignee))}</td><td>${e(t.due || "No date")}</td><td>${e(t.priority)}</td><td>${t.estimate}h / ${hours(t)}h</td>${enabled("customFields") ? data.settings.fields.map((f) => `<td>${e(t.custom[f.id] ?? "")}</td>`).join("") : ""}</tr>`).join("")}</tbody></table></div>${rows.length ? "" : '<p class="task-empty">No tasks match this view.</p>'}`;
  }
  function calendar(rows) {
    const first = new Date(year, month, 1),
      start = new Date(year, month, 1 - first.getDay());
    return `<div class="task-view-heading">${b("← Previous", "month-prev")}<h2>${e(first.toLocaleDateString(undefined, { month: "long", year: "numeric" }))}</h2>${b("Next →", "month-next")}</div><div class="task-calendar-scroll"><div class="task-calendar">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((s) => `<strong>${s}</strong>`).join("")}${Array.from(
      { length: 42 },
      (_, i) => {
        const current = new Date(start);
        current.setDate(current.getDate() + i);
        const tasks = rows.filter((t) => t.due === day(current));
        return `<div class="task-day ${current.getMonth() !== month ? "outside" : ""}"><time>${current.getDate()}</time>${tasks.map((t) => `<button data-task-action="detail" data-id="${t.id}">${e(t.title)}</button>`).join("")}</div>`;
      },
    ).join(
      "",
    )}</div></div><p class="field-hint">Tasks appear on their due date. Undated tasks stay in Board and List.</p>`;
  }
  function timeline(rows) {
    const dated = rows.filter((t) => t.due),
      start = new Date();
    start.setDate(start.getDate() - 7);
    const origin = new Date(day(start)).getTime(),
      ms = 86400000;
    return `<p class="field-hint">A 60-day view from task creation to its deadline. Earlier or later dates are clipped at the edges.</p><div class="task-timeline">${
      dated
        .map((t) => {
          const begin = Math.max(
              0,
              Math.min(
                59,
                (new Date(day(t.createdAt)).getTime() - origin) / ms,
              ),
            ),
            end = Math.max(
              begin + 1,
              Math.min(60, (new Date(t.due).getTime() - origin) / ms + 1),
            );
          return `<div class="task-timeline-row"><button data-task-action="detail" data-id="${t.id}">${e(t.title)}</button><div class="task-track"><span style="left:${(begin / 60) * 100}%;width:${((end - begin) / 60) * 100}%" title="Due ${e(t.due)}">${e(t.due)}</span></div></div>`;
        })
        .join("") ||
      '<p class="task-empty">Add due dates to see a timeline.</p>'
    }</div>`;
  }
  function plans() {
    const goals = data.tasks.filter((t) => t.type === "Goal" && !t.archived);
    return `<section class="workflow-panel"><div class="workflow-bar"><h2>Goals</h2>${data.isOwner ? b("Add goal", "goal") : ""}</div>${
      goals
        .map((g) => {
          const parts = data.tasks.filter(
              (t) => t.parentId === g.id && !t.archived,
            ),
            done = parts.filter((t) => t.status === "Done").length;
          return `<article class="task-plan"><button class="task-title" data-task-action="detail" data-id="${g.id}">${e(g.title)}</button><span>${done} of ${parts.length} steps done</span><progress value="${done}" max="${parts.length || 1}"></progress></article>`;
        })
        .join("") ||
      "<p>Connect smaller tasks to a Goal to track a larger result.</p>"
    }</section>${[
      ["cycles", "Work cycles", "Short periods of planned work."],
      ["deliveries", "Deliveries", "Work that will be delivered together."],
    ]
      .map(
        ([key, label, description]) =>
          `<section class="workflow-panel"><div class="workflow-bar"><div><h2>${label}</h2><p>${description}</p></div>${data.isOwner ? b("Add " + (key === "cycles" ? "work cycle" : "delivery"), key) : ""}</div>${
            data[key]
              .map((plan) => {
                const tasks = data.tasks.filter(
                    (t) =>
                      (key === "cycles" ? t.cycleId : t.deliveryId) ===
                        plan.id && !t.archived,
                  ),
                  done = tasks.filter((t) => t.status === "Done").length;
                return `<article class="task-plan"><strong>${e(plan.name)}</strong><span>${e(plan.start || "No start date")} → ${e(plan.end || "No end date")} · ${e(plan.state)}</span><p>${done} of ${tasks.length} visible tasks complete${plan.summary ? ` · At close: ${plan.summary.done}/${plan.summary.total}` : ""}</p>${
                  data.isOwner
                    ? `<select class="input" data-task-plan="${key}" data-id="${plan.id}" aria-label="State for ${e(plan.name)}">${options(
                        ["planned", "active", "finished"].map((s) => [s, s]),
                        plan.state,
                      )}</select>`
                    : ""
                }</article>`;
              })
              .join("") ||
            "<p>No plans yet. Add tasks first, then group them when useful.</p>"
          }</section>`,
      )
      .join("")}`;
  }
  function bars(values, labels, color = "var(--accent)") {
    const max = Math.max(1, ...values);
    return `<div class="task-chart" role="img" aria-label="${e(labels.map((l, i) => l + ": " + values[i]).join("; "))}">${values.map((n, i) => `<div><span>${e(labels[i])}</span><i style="width:${(n / max) * 100}%;background:${color}"></i><strong>${Number.isInteger(n) ? n : n.toFixed(1)}</strong></div>`).join("")}</div>`;
  }
  function reports(rows) {
    const completed = rows.filter((t) => t.status === "Done"),
      today = day(Date.now()),
      overdue = rows.filter(
        (t) => t.due && t.due < today && t.status !== "Done",
      ),
      cycle =
        filter.cycleId && data.cycles.find((c) => c.id === filter.cycleId),
      points = Array.from({ length: 14 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - 13 + i);
        const date = day(d),
          end = new Date(date + "T23:59:59").getTime();
        return {
          label: date.slice(5),
          created: rows.filter((t) => day(t.createdAt) === date).length,
          finished: rows.filter(
            (t) => t.completedAt && day(t.completedAt) === date,
          ).length,
          left: rows.filter(
            (t) =>
              t.createdAt <= end && (!t.completedAt || t.completedAt > end),
          ).length,
          done: rows.filter((t) => t.completedAt && t.completedAt <= end)
            .length,
        };
      });
    const lead = completed.length
      ? completed.reduce(
          (n, t) => n + (t.completedAt - t.createdAt) / 86400000,
          0,
        ) / completed.length
      : 0;
    const flowing = completed.filter((t) => t.startedAt),
      cycleDays = flowing.length
        ? flowing.reduce(
            (n, t) => n + (t.completedAt - t.startedAt) / 86400000,
            0,
          ) / flowing.length
        : 0;
    return `<div class="task-metrics"><article><span>Visible tasks</span><strong>${rows.length}</strong></article><article><span>Completed</span><strong>${completed.length}</strong></article><article><span>Overdue</span><strong>${overdue.length}</strong></article><article><span>Average completion time</span><strong>${lead.toFixed(1)} days</strong></article></div><p class="field-hint">Reports use the current task selection and recorded creation/completion dates. Historical scope changes are not reconstructed. ${cycle ? "Current cycle: " + e(cycle.name) : "Choose a work cycle in Filter for its progress."} Time from first work to completion: ${cycleDays.toFixed(1)} days.</p>${chartChooser()}<div class="task-report-grid"><section class="workflow-panel"><h2>Work by step</h2>${bars(
      data.settings.steps.map((s) => rows.filter((t) => t.status === s).length),
      data.settings.steps,
    )}</section><section class="workflow-panel"><h2>Remaining work · 14 days</h2>${bars(
      points.map((p) => p.left),
      points.map((p) => p.label),
    )}</section><section class="workflow-panel"><h2>Finished work · 14 days</h2>${bars(
      points.map((p) => p.done),
      points.map((p) => p.label),
      "var(--positive)",
    )}</section><section class="workflow-panel"><h2>New and finished</h2><p>${points.reduce((n, p) => n + p.created, 0)} created · ${points.reduce((n, p) => n + p.finished, 0)} finished in the last 14 days.</p>${bars(
      points.map((p) => p.finished),
      points.map((p) => p.label),
      "var(--positive)",
    )}</section><section class="workflow-panel"><h2>Completed per work cycle</h2>${bars(
      data.cycles.map(
        (c) =>
          c.summary?.done ??
          rows.filter((t) => t.cycleId === c.id && t.status === "Done").length,
      ),
      data.cycles.map((c) => c.name),
    )}</section><section class="workflow-panel"><h2>Workload and time</h2>${data.members
      .map((m) => {
        const tasks = rows.filter((t) => t.assignee === m.id && !t.archived),
          planned = tasks
            .filter((t) => t.status !== "Done")
            .reduce((n, t) => n + t.estimate, 0);
        return `<p><strong>${e(m.name)}</strong> · ${planned}h open / ${data.settings.capacity}h capacity · ${tasks.reduce((n, t) => n + hours(t), 0)}h logged ${planned > data.settings.capacity ? '<span class="task-overdue">Over capacity</span>' : ""}</p>`;
      })
      .join("")}</section>${extraCharts(rows)}</div>`;
  }
  const chartNames = [
    ["steps", "Work by step"],
    ["remaining", "Remaining work"],
    ["finished", "Finished work"],
    ["new", "New and finished"],
    ["pace", "Completed per cycle"],
    ["time", "Workload and time"],
    ["flow", "Flow over time"],
    ["speed", "Time to finish"],
  ];
  function chartChoices() {
    try {
      const saved = JSON.parse(
        localStorage.getItem("task-charts-" + project.id + "-" + data.me),
      );
      if (Array.isArray(saved))
        return saved.filter((v) => chartNames.some((n) => n[0] === v));
    } catch {}
    return ["steps", "remaining", "time"];
  }
  function chartChooser() {
    const selected = chartChoices();
    return `<details class="task-extra task-chart-choice" ${chartOpen ? "open" : ""}><summary>Choose charts</summary><div class="task-chart-options">${chartNames.map(([id, name]) => `<label class="control-check"><input type="checkbox" data-task-chart="${id}" ${selected.includes(id) ? "checked" : ""}>${name}</label>`).join("")}</div></details>`;
  }
  function extraCharts(rows) {
    const steps = data.settings.steps,
      colors = [
        "#788acb",
        "#cda353",
        "#a27db7",
        "#63a482",
        "#6f9eac",
        "#b48073",
        "#8a90a4",
        "#71947c",
      ],
      points = Array.from({ length: 14 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - 13 + i);
        const end = new Date(day(d) + "T23:59:59").getTime(),
          counts = steps.map(() => 0);
        for (const t of rows.filter((t) => t.createdAt <= end)) {
          const events = data.events
              .filter((v) => v.taskId === t.id && v.time <= end && v.to)
              .sort((a, b) => b.time - a.time),
            status = events[0]?.to || "To do",
            index = steps.indexOf(status);
          if (index >= 0) counts[index]++;
        }
        return { date: day(d), counts };
      }),
      maximum = Math.max(
        1,
        ...points.map((p) => p.counts.reduce((a, b) => a + b, 0)),
      ),
      rects = points
        .map((p, i) => {
          let offset = 0;
          return p.counts
            .map((n, j) => {
              const height = (n / maximum) * 145,
                y = 160 - offset - height;
              offset += height;
              return `<rect x="${15 + i * 28}" y="${y}" width="22" height="${height}" fill="${colors[j]}"><title>${e(p.date + " · " + steps[j] + ": " + n)}</title></rect>`;
            })
            .join("");
        })
        .join(""),
      completed = rows
        .filter((t) => t.completedAt && t.startedAt)
        .sort((a, b) => a.completedAt - b.completedAt)
        .slice(-40),
      durations = completed.map((t) =>
        Math.max(0, (t.completedAt - t.startedAt) / 86400000),
      ),
      maxDays = Math.max(1, ...durations),
      average = durations.length
        ? durations.reduce((a, b) => a + b, 0) / durations.length
        : 0;
    return `<section class="workflow-panel"><h2>Flow over time</h2><p>Tasks in each work step at the end of each day, using retained task events.</p><svg class="task-report-svg" viewBox="0 0 420 180" role="img" aria-label="Task flow for the last fourteen days">${rects}<path d="M10 161H410" stroke="currentColor" opacity=".25"/></svg><div class="task-chart-options">${steps.map((s, i) => `<small><i style="background:${colors[i]}"></i>${e(s)}</small>`).join("")}</div></section><section class="workflow-panel"><h2>Time to finish</h2><p>Each dot is a completed task, from its first work step to completion. Average: ${average.toFixed(1)} days.</p><svg class="task-report-svg" viewBox="0 0 420 180" role="img" aria-label="Completion time for up to forty recent tasks"><path d="M10 ${160 - (average / maxDays) * 140}H410" stroke="currentColor" stroke-dasharray="4 4" opacity=".4"/>${durations.map((n, i) => `<circle cx="${20 + (i / Math.max(1, durations.length - 1)) * 380}" cy="${160 - (n / maxDays) * 140}" r="4" fill="var(--accent)"><title>${e(completed[i].title + ": " + n.toFixed(1) + " days")}</title></circle>`).join("")}</svg>${durations.length ? "" : "<p>Finish a task to start seeing delivery times.</p>"}</section>`;
  }
  function tools() {
    if (!data.isOwner)
      return "<p>Only the owner or an admin can change these settings.</p>";
    return `<section class="workflow-panel"><h2>Extra tools</h2><p>Everything here is optional. Most teams can leave it off.</p><div class="task-tool-grid">${[
      ["planning", "Planning", "Goals, work cycles, deliveries and capacity."],
      [
        "reports",
        "Progress reports",
        "Completion trends, remaining work and time.",
      ],
      [
        "customFields",
        "Extra details",
        "Your own text, number, date, choice and calculated fields.",
      ],
      [
        "automation",
        "Simple rules",
        "Assign work, set priority or add a tag when something happens.",
      ],
      [
        "requests",
        "Work requests",
        "Allow members to submit requests and create an optional public form.",
      ],
    ]
      .map(
        ([key, name, description]) =>
          `<label class="task-tool"><input type="checkbox" id="task-setting-${key}" data-task-setting="${key}" ${enabled(key) ? "checked" : ""}><span><strong>${name}</strong><small>${description}</small></span></label>`,
      )
      .join(
        "",
      )}</div></section><section class="workflow-panel"><h2>Work steps and approvals</h2><p>${e(data.settings.steps.join(" → "))}</p><div class="workflow-buttons">${b("Edit work steps", "steps")}${b("Completion requirements", "requirements")}${enabled("planning") ? b("Set weekly capacity", "capacity") : ""}</div></section>${enabled("customFields") ? `<section class="workflow-panel"><div class="workflow-bar"><h2>Extra task details</h2>${b("Add a field", "field")}</div>${data.settings.fields.map((f) => `<p><strong>${e(f.name)}</strong> · ${e(f.type === "calculated" ? "calculation" : f.type)}</p>`).join("") || "<p>No extra details yet.</p>"}</section>` : ""}${enabled("automation") ? `<section class="workflow-panel"><div class="workflow-bar"><h2>When this happens, do that</h2>${b("Add a rule", "rule")}</div>${data.rules.map((r) => `<div class="task-plan"><strong>${e(r.name)}</strong><p>When a task is ${r.trigger === "created" ? "created" : "moved" + (r.when ? " to " + e(r.when) : "")}, ${e(r.action)}: ${e(r.action === "assign" ? member(r.value) : r.value)}.</p>${b("Remove rule", "remove-rule", r.id)}</div>`).join("") || "<p>No rules yet. Rules run when a task is created or changes step.</p>"}</section>` : ""}${enabled("requests") ? `<section class="workflow-panel"><h2>Request link</h2><p>A public link accepts a task title, description and reply email. It never displays project tasks. Links expire after 7 days; creating a new one replaces the old link.</p>${b(data.form?.enabled ? "Replace request link" : "Create request link", "form")}${data.form?.enabled ? b("Revoke link", "revoke-form") : ""}<div id="task-form-link"></div></section>` : ""}<section class="workflow-panel"><h2>Project starters</h2><p>Add a goal and a few ready-made tasks.</p><div class="workflow-buttons">${[
      ["website", "Website delivery"],
      ["software", "Software delivery"],
      ["requests", "Customer requests"],
    ]
      .map(([id, name]) => b(name, "starter", id))
      .join(
        "",
      )}</div></section><section class="workflow-panel"><h2>Connections and advanced services</h2><p>These services require separate setup before they can run. They are not connected to this project.</p><div class="task-service-grid">${[
      [
        "AI assistance",
        "AI planning, chat, formula suggestions, agents and meeting summaries need an AI provider and its credentials.",
      ],
      [
        "Code and chat apps",
        "GitHub, GitLab, Bitbucket, Slack, Teams and document services need account authorization and webhook setup.",
      ],
      [
        "Company security",
        "Company sign-in, approved-network access, data-region choices and isolated test environments need infrastructure configuration.",
      ],
      [
        "Scheduled reminders",
        "This release has in-app notices. Background reminders, email and push delivery need a job runner and notification provider.",
      ],
    ]
      .map(
        ([title, description]) =>
          `<article><strong>${title}</strong><span class="workflow-badge">Setup required</span><p>${description}</p></article>`,
      )
      .join(
        "",
      )}</div></section><section class="workflow-panel"><h2>Pause tasks</h2><p>Nobody can change tasks while they are paused. Nothing is deleted.</p>${b("Pause tasks", "archive-planning")}</section>`;
  }
  function history() {
    return `<section class="workflow-panel"><h2>Task history</h2><p>The latest 1,500 task and tool events are retained. This is a project activity record.</p>${
      data.events
        .slice()
        .reverse()
        .map(
          (v) =>
            `<div class="task-history"><strong>${e(v.title || "Task settings")}</strong><span>${e(v.type.replaceAll("_", " "))}${v.from && v.to && v.from !== v.to ? " · " + e(v.from) + " → " + e(v.to) : ""}</span><small>${e(v.actor === "automatic" ? "Automatic rule" : v.actor === "external" ? "Request form" : member(v.actor))} · ${e(new Date(v.time).toLocaleString())}</small></div>`,
        )
        .join("") || "<p>No task history yet.</p>"
    }</section>`;
  }
  function notices() {
    const words = { comment: "wrote a comment", help: "needs help", assigned: "gave you this task", updated: "changed this task", created: "added this task", completed: "finished this task" };
    return `<section class="workflow-panel"><div class="workflow-bar"><h2>Your updates</h2>${data.notices.some((n) => !n.read) ? b("Mark all as read", "read-all") : ""}</div>${
      data.notices
        .slice()
        .reverse()
        .map(
          (n) =>
            `<article class="task-plan notice ${n.read ? "" : "unread"}"><button class="task-title" data-task-action="notice" data-id="${n.taskId}">${e(data.tasks.find((t) => t.id === n.taskId)?.title || "Task")}</button><p>${n.actor && data.members.some((m) => m.id === n.actor) ? e(member(n.actor)) + " " + (words[n.kind] || "changed this task") : e((words[n.kind] || n.kind).replace(/^./, (c) => c.toUpperCase()))} · ${e(showTime(n.time))}</p></article>`,
        )
        .join("") || "<p>Nothing new. Comments, help requests and tasks given to you show here.</p>"
    }</section>`;
  }
  function bind() {
    root.onclick = guard(async (ev) => {
      if (ev.target.closest(".task-chart-choice>summary")) {
        chartOpen = !ev.target.closest("details").open;
        return;
      }
      if (ev.target.closest(".task-filters>summary")) {
        filtersOpen = !ev.target.closest("details").open;
        return;
      }
      if (!ev.target.closest(".task-more"))
        root
          .querySelectorAll(".task-more[open]")
          .forEach((d) => (d.open = false));
      const tabButton = ev.target.closest("[data-task-tab]");
      if (tabButton) {
        tab = tabButton.dataset.taskTab;
        paint();
        return;
      }
      const button = ev.target.closest("[data-task-action]");
      if (!button) return;
      const action = button.dataset.taskAction,
        id = button.dataset.id;
      root
        .querySelectorAll(".task-more[open]")
        .forEach((d) => (d.open = false));
      if (action === "enable") {
        const template = root.querySelector("#task-starter").value;
        await act("settings", {
          revision: data.revision,
          settings: { enabled: true },
        });
        if (template)
          await act("template", { revision: data.revision, template });
        return;
      }
      if (action === "new" || action === "goal")
        return editTask(null, action === "goal" ? "Goal" : "Task");
      if (action === "detail") return detail(id);
      if (action === "request") return requestDialog();
      if (action === "quick") {
        filter = { search: filter.search, assignee: id === "mine" ? "me" : "", help: id === "help" };
        paint();
        return;
      }
      if (action === "notice") return detail(id);
      if (action === "read-all") {
        await act("notices", {});
        return ctx.refreshSignals();
      }
      if (["timeline", "tools", "history", "notices"].includes(action)) {
        tab = action;
        paint();
        return;
      }
      if (action === "queue") {
        filter = { queue: "yes" };
        tab = "list";
        paint();
        return;
      }
      if (action === "clear") {
        filter = {};
        paint();
        return;
      }
      if (action === "unselect") {
        selected.clear();
        paint();
        return;
      }
      if (action === "month-prev" || action === "month-next") {
        month += action === "month-prev" ? -1 : 1;
        if (month < 0) {
          month = 11;
          year--;
        }
        if (month > 11) {
          month = 0;
          year++;
        }
        paint();
        return;
      }
      if (action === "save-view")
        return dialog(
          "Save this view",
          input("name", "View name", "", "text", 'required maxlength="60"') +
            (data.isOwner
              ? '<label class="control-check"><input type="checkbox" name="shared">Share the filters with project members</label>'
              : ""),
          "Save view",
          async (form) =>
            act("views", {
              revision: data.revision,
              name: field(form, "name"),
              filters: filter,
              shared: form.elements.shared?.checked || false,
            }),
        );
      if (action === "export") {
        const header = [
            "Title",
            "Description",
            "Type",
            "Status",
            "Priority",
            "Due date",
            "Estimate hours",
            "Tags",
            "Work area",
          ],
          cell = (s) =>
            '"' +
            String(s ?? "")
              .replace(/^[=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
          csv = [
            header,
            ...lists().map((t) => [
              t.title,
              t.description,
              t.type,
              t.status,
              t.priority,
              t.due,
              t.estimate,
              t.tags.join("; "),
              t.area,
            ]),
          ]
            .map((r) => r.map(cell).join(","))
            .join("\r\n");
        download(
          new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
          "project-tasks.csv",
        );
        return;
      }
      if (action === "cross-search") return crossSearch();
      if (action === "import") return importDialog();
      if (action === "bulk") return bulkDialog();
      if (action === "cycles" || action === "deliveries")
        return planDialog(action);
      if (action === "starter")
        return dialog(
          "Add project starter",
          "<p>This adds a new goal and three tasks.</p>",
          "Add starter",
          () => act("template", { revision: data.revision, template: id }),
        );
      if (action === "steps")
        return dialog(
          "Work steps",
          input(
            "steps",
            "Steps, separated by commas",
            data.settings.steps.join(", "),
          ) +
            '<p class="field-hint">Keep To do first, Done last, and a Review step. Move tasks before removing a used step.</p>' +
            data.settings.steps
              .map((s, i) =>
                input(
                  "limit" + i,
                  s + " work limit (0 = no warning)",
                  data.settings.wip[s] || 0,
                  "number",
                  'min="0" max="500"',
                ),
              )
              .join(""),
          "Save steps",
          (form) =>
            act("settings", {
              revision: data.revision,
              settings: {
                steps: field(form, "steps")
                  .split(",")
                  .map((s) => s.trim()),
                wip: Object.fromEntries(
                  data.settings.steps.map((s, i) => [
                    s,
                    Number(field(form, "limit" + i)),
                  ]),
                ),
              },
            }),
        );
      if (action === "requirements")
        return dialog(
          "Before a task can be completed",
          [
            ["approval", "The owner or an admin must approve it"],
            ["requireOwner", "A person must be assigned"],
            ["requireDate", "A due date must be set"],
          ]
            .map(
              ([key, label]) =>
                `<label class="control-check"><input type="checkbox" name="${key}" ${data.settings[key] ? "checked" : ""}>${label}</label>`,
            )
            .join("") +
            '<p class="field-hint">Dependencies and checklist steps must always be finished.</p>',
          "Save requirements",
          (form) =>
            act("settings", {
              revision: data.revision,
              settings: Object.fromEntries(
                ["approval", "requireOwner", "requireDate"].map((key) => [
                  key,
                  form.elements[key].checked,
                ]),
              ),
            }),
        );
      if (action === "capacity")
        return dialog(
          "Weekly capacity",
          input(
            "capacity",
            "Planned hours per person",
            data.settings.capacity,
            "number",
            'min="0" max="168"',
          ),
          "Save capacity",
          (form) =>
            act("settings", {
              revision: data.revision,
              settings: { capacity: Number(field(form, "capacity")) },
            }),
        );
      if (action === "field") return fieldDialog();
      if (action === "rule") return ruleDialog();
      if (action === "remove-rule")
        return dialog(
          "Remove this rule?",
          "<p>Future task changes will stop using it.</p>",
          "Remove rule",
          async () => {
            await api(base + "/rules/" + id, "DELETE", {
              revision: data.revision,
            });
            await load();
          },
        );
      if (action === "form") {
        const result = await api(base + "/form", "POST", {
          revision: data.revision,
        });
        await load();
        const url =
            location.origin +
            "/request?project=" +
            project.id +
            "&form=" +
            result.token,
          target = root.querySelector("#task-form-link");
        target.innerHTML = `<label class="field" for="request-copy">Copy this link now</label><input id="request-copy" class="input" readonly value="${e(url)}"><p class="field-hint">Share it only with people you want to receive requests from.</p>`;
        target.querySelector("input").select();
        return;
      }
      if (action === "revoke-form")
        return act("form", { revision: data.revision, enabled: false });
      if (action === "archive-planning")
        return dialog(
          "Pause tasks?",
          "<p>Nothing is deleted. You can turn them on again later.</p>",
          "Pause tasks",
          () =>
            act("settings", {
              revision: data.revision,
              settings: { archived: true },
            }),
        );
      if (action === "reopen")
        return act("settings", {
          revision: data.revision,
          settings: { archived: false },
        });
    });
    root.onkeydown = (ev) => {
      if (ev.key === "Escape") {
        const menu = root.querySelector(".task-more[open]");
        if (menu) {
          ev.preventDefault();
          menu.open = false;
          menu.querySelector("summary").focus();
        }
      }
    };
    root.onfocusout = (ev) => {
      const menu = ev.target.closest(".task-more");
      if (menu?.open && !menu.contains(ev.relatedTarget)) menu.open = false;
    };
    root.onchange = guard(async (ev) => {
      const t = ev.target;
      if (t.dataset.taskChart) {
        chartOpen = true;
        const selected = new Set(chartChoices());
        t.checked
          ? selected.add(t.dataset.taskChart)
          : selected.delete(t.dataset.taskChart);
        try {
          localStorage.setItem(
            "task-charts-" + project.id + "-" + data.me,
            JSON.stringify([...selected]),
          );
        } catch {}
        paint();
        return;
      }
      if (t.dataset.taskSetting)
        return act("settings", {
          revision: data.revision,
          settings: { [t.dataset.taskSetting]: t.checked },
        });
      if (t.dataset.taskStatus)
        return patch(
          data.tasks.find((v) => v.id === t.dataset.taskStatus),
          { action: "status", status: t.value },
        );
      if (t.dataset.taskSelect) {
        t.checked
          ? selected.add(t.dataset.taskSelect)
          : selected.delete(t.dataset.taskSelect);
        paint();
        return;
      }
      if (t.id === "task-group") {
        group = t.value;
        paint();
        return;
      }
      if (t.id === "task-saved") {
        const v = data.views.find((v) => v.id === t.value);
        if (v) {
          filter = { ...v.filters };
          paint();
        }
        return;
      }
      if (t.id.startsWith("task-filter-")) {
        filter[t.id.slice(12)] = t.value;
        filtersOpen = true;
        paint();
        return;
      }
      if (t.dataset.taskPlan) {
        await api(
          base + "/" + t.dataset.taskPlan + "/" + t.dataset.id,
          "PATCH",
          { revision: data.revision, state: t.value },
        );
        await load();
      }
    });
    root.oninput = (ev) => {
      if (ev.target.id !== "task-search") return;
      filter.search = ev.target.value;
      const selection = ev.target.selectionStart;
      paint();
      const next = root.querySelector("#task-search");
      next.focus();
      next.setSelectionRange(selection, selection);
    };
    root.ondragstart = (ev) => {
      const card = ev.target.closest("[data-task-card]");
      if (card?.draggable)
        ev.dataTransfer.setData("text/plain", card.dataset.taskCard);
    };
    root.ondragover = (ev) => {
      if (ev.target.closest("[data-task-drop]")) ev.preventDefault();
    };
    root.ondrop = guard(async (ev) => {
      const column = ev.target.closest("[data-task-drop]");
      if (!column) return;
      ev.preventDefault();
      const t = data.tasks.find(
        (t) => t.id === ev.dataTransfer.getData("text/plain"),
      );
      if (t?.canUpdate && t.status !== column.dataset.taskDrop)
        await patch(t, { action: "status", status: column.dataset.taskDrop });
    });
  }
  function dialog(title, content, submit, callback, options = {}) {
    return openDialog(
      title,
      "",
      content,
      submit,
      async (form) => {
        await callback(form);
        ctx.close();
      },
      options,
    );
  }
  function editTask(t = null, kind = "Task") {
    const current = t || {
      title: "",
      description: "",
      type: kind,
      status: "To do",
      priority: "Normal",
      assignee: "",
      due: "",
      estimate: 0,
      effort: "Not set",
      visibility: "team",
      allowUpdates: true,
      parentId: "",
      blockedBy: [],
      relatedIds: [],
      duplicateOf: "",
      tags: [],
      area: "",
      cycleId: "",
      deliveryId: "",
      custom: {},
      checklist: [],
    };
    const extraFields = enabled("customFields")
      ? data.settings.fields
          .filter((f) => f.type !== "calculated")
          .map((f) =>
            f.type === "choice"
              ? select(
                  "custom-" + f.id,
                  f.name,
                  [["", "Not set"], ...f.options.map((s) => [s, s])],
                  current.custom[f.id],
                )
              : input(
                  "custom-" + f.id,
                  f.name,
                  current.custom[f.id] ?? "",
                  f.type === "number"
                    ? "number"
                    : f.type === "date"
                      ? "date"
                      : "text",
                  f.type === "number"
                    ? 'min="0" max="10000" step="any"'
                    : 'maxlength="300"',
                ),
          )
          .join("")
      : "";
    dialog(
      t ? "Edit task" : "Add a " + kind.toLowerCase(),
      input(
        "title",
        "What needs doing?",
        current.title,
        "text",
        'required maxlength="140" autofocus',
      ) +
        select(
          "assignee",
          "Who will do it?",
          [["", "Decide later"], ...data.members.map((m) => [m.id, m.id === data.me ? m.name + " (you)" : m.name])],
          current.assignee,
        ) +
        input("due", "Finish by (optional)", current.due, "date") +
        `<label class="field" for="task-description">Details (optional)</label><textarea class="input" name="description" id="task-description" maxlength="5000">${e(current.description)}</textarea><details class="task-extra"><summary>More options</summary>${select(
          "type",
          "Kind of work",
          ["Goal", "Feature", "Task", "Fix", "Request", "Step"].map((s) => [
            s,
            s,
          ]),
          current.type,
        )}${select(
          "status",
          "Step",
          data.settings.steps.map((s) => [s, s]),
          current.status,
        )}${select(
          "priority",
          "Priority",
          ["Low", "Normal", "High", "Urgent"].map((s) => [s, s]),
          current.priority,
        )}${select(
          "effort",
          "Size",
          ["Not set", "Small", "Medium", "Large"].map((s) => [s, s]),
          current.effort,
        )}${input("estimate", "Estimated hours", current.estimate, "number", 'min="0" max="10000" step="0.25"')}${select("parentId", "Part of", [["", "Independent task"], ...data.tasks.filter((v) => !v.archived && v.id !== t?.id).map((v) => [v.id, v.title])], current.parentId)}${select("duplicateOf", "Duplicate of", [["", "No duplicate"], ...data.tasks.filter((v) => v.id !== t?.id).map((v) => [v.id, v.title])], current.duplicateOf || "")}${input("tags", "Tags, separated by commas", current.tags.join(", "))}${input("area", "Work area", current.area)}${select(
          "visibility",
          "Who can see this task?",
          [
            ["team", "Everyone in this project"],
            ["assigned", "Private: only the person doing it, the person who added it, the owner and admins"],
          ],
          current.visibility,
        )}<label class="control-check"><input name="allowUpdates" type="checkbox" ${current.allowUpdates ? "checked" : ""}>The person doing it can move it and update it</label>${enabled("planning") ? select("cycleId", "Work cycle", [["", "No cycle"], ...data.cycles.map((v) => [v.id, v.name])], current.cycleId) + select("deliveryId", "Delivery", [["", "No delivery"], ...data.deliveries.map((v) => [v.id, v.name])], current.deliveryId) : ""}<fieldset class="control-fieldset"><legend>Waiting for</legend>${
          data.tasks
            .filter((v) => !v.archived && v.id !== t?.id)
            .map(
              (v) =>
                `<label class="control-check"><input name="blockers" type="checkbox" value="${v.id}" ${current.blockedBy.includes(v.id) ? "checked" : ""}>${e(v.title)}</label>`,
            )
            .join("") || "<p>No other tasks yet.</p>"
        }</fieldset><fieldset class="control-fieldset"><legend>Related work</legend>${
          data.tasks
            .filter((v) => v.id !== t?.id)
            .map(
              (v) =>
                `<label class="control-check"><input name="related" type="checkbox" value="${v.id}" ${(current.relatedIds || []).includes(v.id) ? "checked" : ""}>${e(v.title)}</label>`,
            )
            .join("") || "<p>No other tasks yet.</p>"
        }</fieldset>${extraFields}${input("newChecklist", "Add checklist steps, separated by semicolons", "")}</details>`,
      t ? "Save task" : "Add task",
      async (form) => {
        const value = {
          title: field(form, "title"),
          assignee: field(form, "assignee"),
          due: field(form, "due"),
          description: field(form, "description"),
          type: field(form, "type"),
          status: field(form, "status"),
          priority: field(form, "priority"),
          effort: field(form, "effort"),
          estimate: Number(field(form, "estimate")),
          parentId: field(form, "parentId"),
          duplicateOf: field(form, "duplicateOf"),
          relatedIds: [
            ...form.querySelectorAll('[name="related"]:checked'),
          ].map((i) => i.value),
          tags: field(form, "tags")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          area: field(form, "area"),
          visibility: field(form, "visibility"),
          allowUpdates: form.elements.allowUpdates.checked,
          blockedBy: [
            ...form.querySelectorAll('[name="blockers"]:checked'),
          ].map((i) => i.value),
          cycleId: enabled("planning")
            ? field(form, "cycleId")
            : current.cycleId,
          deliveryId: enabled("planning")
            ? field(form, "deliveryId")
            : current.deliveryId,
          custom: { ...current.custom },
        };
        for (const f of data.settings.fields.filter(
          (f) => f.type !== "calculated",
        ))
          if (form.elements["custom-" + f.id]) {
            const val = field(form, "custom-" + f.id);
            value.custom[f.id] =
              f.type === "number" && val !== "" ? Number(val) : val;
          }
        const checklist = [
          ...current.checklist,
          ...field(form, "newChecklist")
            .split(";")
            .map((s) => s.trim())
            .filter(Boolean)
            .map((title) => ({ title })),
        ];
        if (t)
          await api(base + "/tasks/" + t.id, "PATCH", {
            ...value,
            checklist,
            version: t.version,
          });
        else {
          const result = await api(base + "/tasks", "POST", value);
          if (checklist.length) {
            await load();
            await api(base + "/tasks/" + result.id, "PATCH", {
              version: 0,
              checklist,
            });
          }
        }
        await load();
        notify(t ? "Task saved." : "Task added.");
      },
    );
  }
  function detail(id) {
    const t = data.tasks.find((t) => t.id === id);
    if (!t) return;
    const can = t.canUpdate && !t.archived,
      titleOf = (id) => e(data.tasks.find((v) => v.id === id)?.title || "Task"),
      time = (value) => e(showTime(value)),
      action = (label, name, style = "secondary") =>
        `<button type="button" class="button ${style}" data-detail="${name}">${label}</button>`,
      canAsk =
        !t.help &&
        !t.archived &&
        t.status !== "Done" &&
        (t.canUpdate || t.assignee === data.me);
    // Opening a task counts as reading its updates.
    if (data.notices.some((n) => n.taskId === id && !n.read)) {
      data.notices.forEach((n) => n.taskId === id && (n.read = true));
      api(base + "/notices", "POST", { taskId: id })
        .then(ctx.refreshSignals)
        .catch(() => {});
    }
    const links = [
      t.parentId && `Part of: ${titleOf(t.parentId)}`,
      (t.blockedBy.length || t.hasHiddenBlockers) &&
        `Waiting for: ${[...t.blockedBy.map(titleOf), ...(t.hasHiddenBlockers ? ["a private task"] : [])].join(", ")}`,
      t.duplicateOf && `Same as: ${titleOf(t.duplicateOf)}`,
      t.relatedIds?.length && `Related: ${t.relatedIds.map(titleOf).join(", ")}`,
    ].filter(Boolean);
    const content = `<div class="task-detail-meta"><span>#${t.number} · ${e(t.status)}</span><span>${e(member(t.assignee))}</span>${t.due ? `<span class="${isLate(t.due) && t.status !== "Done" ? "late" : ""}">${e(t.status === "Done" ? showDate(t.due) : dueLabel(t.due))}</span>` : ""}${t.priority === "Normal" ? "" : `<span>${e(t.priority)}</span>`}${t.visibility === "team" ? "" : "<span>Private</span>"}</div>
    ${t.help ? `<div class="help-box"><p><strong>${t.help.by === data.me ? "You need" : e(member(t.help.by)) + " needs"} help</strong>${t.help.message ? `<br>${e(t.help.message)}` : ""}</p>${can || t.assignee === data.me ? action("Help is no longer needed", "helped") : ""}</div>` : ""}
    ${t.description ? `<p class="task-description">${e(t.description)}</p>` : ""}${links.map((line) => `<p class="quiet">${line}</p>`).join("")}${t.tags.length ? `<p>${t.tags.map((v) => `<span class="workflow-badge">${e(v)}</span>`).join(" ")}</p>` : ""}
    ${can ? select("detail-status", "Move to", data.settings.steps.map((s) => [s, s]), t.status) : ""}
    <div class="workflow-buttons">${can && t.status === "Review" && data.isOwner && data.settings.approval ? action("Approve", "approve", "primary") : ""}${canAsk ? action("Ask for help", "ask") : ""}${t.canEdit ? action("Edit", "edit") : ""}</div>
    ${canAsk ? `<div id="task-ask" class="ask-box" hidden><label class="field" for="task-help">What do you need help with?</label><textarea class="input" id="task-help" maxlength="300" placeholder="e.g. The Google login gives an error"></textarea>${action("Tell the team", "help", "primary")}</div>` : ""}
    ${t.checklist.length ? `<h3 class="detail-heading">Checklist · ${t.checklist.filter((c) => c.done).length} of ${t.checklist.length}</h3>${t.checklist.map((c) => `<label class="control-check"><input type="checkbox" data-check-id="${c.id}" ${c.done ? "checked" : ""} ${can ? "" : "disabled"}>${e(c.title)}</label>`).join("")}` : ""}
    <h3 class="detail-heading">Comments</h3>${t.comments.map((c) => `<article class="task-comment"><strong>${e(member(c.actor))}</strong><small>${time(c.time)}</small><p>${e(c.message)}</p>${c.mentions?.length ? `<small>Told: ${c.mentions.map((id) => e(member(id))).join(", ")}</small>` : ""}</article>`).join("") || '<p class="quiet">No comments yet.</p>'}
    ${t.canComment ? `<div class="comment-box"><label class="visually-hidden" for="task-message">Write a comment</label><textarea id="task-message" class="input" maxlength="2000" placeholder="Write a comment"></textarea><div><select class="input" id="task-mention" aria-label="Tell someone"><option value="">Tell someone (optional)</option>${data.members.filter((m) => m.id !== data.me).map((m) => `<option value="${m.id}">${e(m.name)}</option>`).join("")}</select>${action("Send", "comment", "primary")}</div></div>` : ""}
    <details class="task-extra"><summary>Files · ${t.files.length}</summary>${t.files.map((f) => `<button type="button" class="button secondary" data-file-id="${f.id}">${e(f.name)} · ${Math.ceil(f.size / 1024)} KB</button>`).join("")}${can ? '<label class="field" for="task-attachment">Add a file (up to 2 MB)</label><input id="task-attachment" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.csv" class="input">' : ""}</details>
    <details class="task-extra"><summary>Hours and other details</summary><p>${t.estimate} hours planned · ${hours(t)} hours spent · Size: ${e(t.effort)}</p>${data.settings.fields.map((f) => `<p><strong>${e(f.name)}</strong>: ${e(t.custom[f.id] ?? "Not set")}</p>`).join("")}${t.time.map((l) => `<p>${e(l.date)} · ${l.hours}h · ${e(member(l.actor))}${l.note ? " · " + e(l.note) : ""}</p>`).join("")}${can ? action("Add hours", "time") : ""}</details>
    <details class="task-extra"><summary>History</summary>${data.events
      .filter((v) => v.taskId === id)
      .slice()
      .reverse()
      .map(
        (v) =>
          `<p>${e(v.type.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()))}${v.from && v.to && v.from !== v.to ? " · " + e(v.from) + " → " + e(v.to) : ""} · ${time(v.time)}</p>`,
      )
      .join("")}</details>
    <div class="workflow-buttons detail-more">${action(t.watching ? "Stop following" : "Follow", "watch")}${action((t.voted ? "Voted" : "Vote") + " · " + t.voteCount, "vote")}${data.isOwner || t.canEdit ? action(t.archived ? "Reopen" : "Archive", "archive") : ""}${data.isOwner && t.archived ? action("Delete for good", "remove", "danger-text") : ""}</div>`;
    const form = openDialog(t.title, "", content);
    form.querySelectorAll("[data-detail]").forEach(
      (button) =>
        (button.onclick = guard(async () => {
          const action = button.dataset.detail;
          if (action === "edit") {
            ctx.close();
            editTask(t);
            return;
          }
          if (action === "ask") {
            form.querySelector("#task-ask").hidden = false;
            button.hidden = true;
            form.querySelector("#task-help").focus();
            return;
          }
          if (action === "help" || action === "helped") {
            await patch(t, {
              action: "help",
              needed: action === "help",
              message: form.querySelector("#task-help")?.value || "",
            });
            detail(id);
            notify(
              action === "help"
                ? "Your team can see that you need help."
                : "Saved.",
            );
            return;
          }
          if (action === "comment") {
            const message = form.querySelector("#task-message").value.trim(),
              mention = form.querySelector("#task-mention").value;
            if (!message) throw new Error("Write a comment first.");
            await patch(t, {
              action: "comment",
              message,
              mentions: mention ? [mention] : [],
            });
            detail(id);
            document.querySelector("#task-message")?.focus();
            return;
          }
          if (action === "time") {
            ctx.close();
            return dialog(
              "Log time",
              input(
                "hours",
                "Hours spent",
                "",
                "number",
                'required min="0.25" max="24" step="0.25"',
              ) +
                input("date", "Date", day(Date.now()), "date") +
                input(
                  "note",
                  "What did you work on?",
                  "",
                  "text",
                  'maxlength="300"',
                ),
              "Save time",
              (form) =>
                patch(t, {
                  action: "time",
                  hours: Number(field(form, "hours")),
                  date: field(form, "date"),
                  note: field(form, "note"),
                }),
            );
          }
          if (action === "remove") {
            ctx.close();
            return dialog(
              "Delete this task for good?",
              `<p>The task and its comments are deleted. You cannot undo this. Type the task number <strong>${t.number}</strong> to confirm.</p>` +
                input("confirmation", "Task number", "", "number", "required"),
              "Delete for good",
              async (form) => {
                await api(base + "/tasks/" + t.id, "DELETE", {
                  version: t.version,
                  confirmationNumber: Number(field(form, "confirmation")),
                });
                await load();
              },
              { danger: true },
            );
          }
          if (action === "archive") {
            ctx.close();
            return dialog(
              t.archived ? "Reopen task?" : "Archive task?",
              "<p>Nothing is lost. Archived tasks are under Filter.</p>",
              t.archived ? "Reopen" : "Archive",
              () => patch(t, { action: "archive", archived: !t.archived }),
            );
          }
          await patch(
            t,
            action === "approve"
              ? { action: "approve", status: "Done" }
              : { action },
          );
          detail(id);
        })),
    );
    form.querySelector('[name="detail-status"]')?.addEventListener(
      "change",
      guard(async (ev) => {
        await patch(t, { action: "status", status: ev.target.value });
        detail(id);
      }),
    );
    form.querySelectorAll("[data-check-id]").forEach(
      (box) =>
        (box.onchange = guard(async () => {
          await patch(t, {
            action: "check",
            itemId: box.dataset.checkId,
            done: box.checked,
          });
          detail(id);
        })),
    );
    form.querySelectorAll("[data-file-id]").forEach(
      (button) =>
        (button.onclick = guard(async () => {
          const file = await api(
            base + "/files/" + button.dataset.fileId + "?task=" + t.id,
          );
          download(
            new Blob(
              [Uint8Array.from(atob(file.base64), (c) => c.charCodeAt(0))],
              { type: file.mime },
            ),
            file.filename,
          );
        })),
    );
    form.querySelector("#task-attachment")?.addEventListener(
      "change",
      guard(async (ev) => {
        const file = ev.target.files[0];
        if (!file) return;
        if (file.size > 2097152) throw new Error("Choose a file under 2 MB.");
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = "";
        for (let i = 0; i < bytes.length; i += 8192)
          binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        await api(base + "/files", "POST", {
          taskId: t.id,
          version: t.version,
          filename: file.name,
          mime:
            {
              pdf: "application/pdf",
              png: "image/png",
              jpg: "image/jpeg",
              jpeg: "image/jpeg",
              txt: "text/plain",
              csv: "text/csv",
            }[file.name.split(".").pop().toLowerCase()] ||
            file.type ||
            "text/plain",
          base64: btoa(binary),
        });
        await load();
        detail(id);
      }),
    );
  }
  function requestDialog() {
    dialog(
      "Send a work request",
      input(
        "title",
        "What do you need?",
        "",
        "text",
        'required maxlength="140"',
      ) +
        '<label class="field" for="task-request-description">Details</label><textarea class="input" id="task-request-description" name="description" maxlength="5000"></textarea>',
      "Send request",
      (form) =>
        act("tasks", {
          title: field(form, "title"),
          description: field(form, "description"),
        }),
    );
  }
  function planDialog(key) {
    dialog(
      key === "cycles" ? "Plan a work cycle" : "Plan a delivery",
      input("name", "Name", "", "text", 'required maxlength="100"') +
        input("start", "Start date", "", "date") +
        input("end", "End date", "", "date"),
      "Save plan",
      (form) =>
        act(key, {
          revision: data.revision,
          name: field(form, "name"),
          start: field(form, "start"),
          end: field(form, "end"),
        }),
    );
  }
  function bulkDialog() {
    dialog(
      "Change selected tasks",
      select("status", "Work step", [
        ["", "Keep current"],
        ...data.settings.steps.map((s) => [s, s]),
      ]) +
        select("priority", "Priority", [
          ["", "Keep current"],
          ...["Low", "Normal", "High", "Urgent"].map((s) => [s, s]),
        ]) +
        select("assignee", "Assigned to", [
          ["keep", "Keep current"],
          ["", "Unassigned"],
          ...data.members.map((m) => [m.id, m.name]),
        ]),
      "Apply changes",
      async (form) => {
        const body = { revision: data.revision, ids: [...selected] };
        if (field(form, "status")) body.status = field(form, "status");
        if (field(form, "priority")) body.priority = field(form, "priority");
        if (field(form, "assignee") !== "keep")
          body.assignee = field(form, "assignee");
        await api(base + "/tasks/bulk", "POST", body);
        selected.clear();
        await load();
      },
    );
  }
  function fieldDialog() {
    const numbers = data.settings.fields.filter((f) => f.type === "number");
    const form = dialog(
      "Add an extra detail",
      input("name", "Field name", "", "text", 'required maxlength="50"') +
        select("type", "What kind of detail?", [
          ["text", "Text"],
          ["number", "Number"],
          ["date", "Date"],
          ["choice", "Choice"],
          ["calculated", "Calculation"],
        ]) +
        '<div id="task-field-choices" hidden>' +
        input("choices", "Choices, separated by commas") +
        "</div>" +
        `<div id="task-field-calculation" hidden><p class="field-hint">For a calculation, first create two number fields, then choose an operation below. Calculations run safely without code or an AI service.</p>${select(
          "operation",
          "Calculation",
          [
            ["sum", "Add"],
            ["difference", "Subtract"],
            ["product", "Multiply"],
            ["ratio", "Divide"],
          ],
        )}${select(
          "left",
          "First number",
          numbers.map((f) => [f.id, f.name]),
        )}${select(
          "right",
          "Second number",
          numbers.map((f) => [f.id, f.name]),
        )}</div>`,
      "Add field",
      (form) => {
        const type = field(form, "type"),
          value = { name: field(form, "name"), type };
        if (type === "choice")
          value.options = field(form, "choices")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        if (type === "calculated")
          Object.assign(value, {
            operation: field(form, "operation"),
            left: field(form, "left"),
            right: field(form, "right"),
          });
        return act("settings", {
          revision: data.revision,
          settings: { fields: [...data.settings.fields, value] },
        });
      },
    );
    form.elements.type.onchange = () => {
      form.querySelector("#task-field-choices").hidden =
        field(form, "type") !== "choice";
      form.querySelector("#task-field-calculation").hidden =
        field(form, "type") !== "calculated";
    };
  }
  function ruleDialog() {
    const form = dialog(
      "Create a simple rule",
      input("name", "Rule name", "", "text", 'required maxlength="80"') +
        select("trigger", "When", [
          ["created", "A task is created"],
          ["moved", "A task changes work step"],
        ]) +
        select("when", "In this work step", [
          ["", "Any step"],
          ...data.settings.steps.map((s) => [s, s]),
        ]) +
        select("action", "Then", [
          ["priority", "Set priority"],
          ["assign", "Assign a person"],
          ["tag", "Add a tag"],
        ]) +
        '<div id="task-rule-value"></div>',
      "Create rule",
      (form) =>
        act("rules", {
          revision: data.revision,
          name: field(form, "name"),
          trigger: field(form, "trigger"),
          when: field(form, "when"),
          action: field(form, "action"),
          value: field(form, "value"),
        }),
    );
    const update = () => {
      const action = field(form, "action");
      form.querySelector("#task-rule-value").innerHTML =
        action === "assign"
          ? select(
              "value",
              "Assign to",
              data.members.map((m) => [m.id, m.name]),
            )
          : action === "priority"
            ? select(
                "value",
                "Priority",
                ["Low", "Normal", "High", "Urgent"].map((s) => [s, s]),
                "Normal",
              )
            : input(
                "value",
                "Tag to add",
                "",
                "text",
                'required maxlength="30"',
              );
    };
    form.elements.action.onchange = update;
    update();
  }

  function crossSearch() {
    const form = openDialog(
      "Search your projects",
      "Search task titles, descriptions and tags across up to 50 projects you can access.",
      input("crossquery", "Search", "", "search", 'maxlength="200"') +
        '<button class="button secondary" id="task-cross-search" type="button">Search projects</button><div id="task-cross-results" role="status"></div>',
    );
    let ticket = 0;
    form.querySelector("#task-cross-search").onclick = guard(async () => {
      const current = ++ticket,
        result = await api(
          "account/work-search?q=" +
            encodeURIComponent(field(form, "crossquery")),
        );
      if (!form.isConnected || current !== ticket) return;
      form.querySelector("#task-cross-results").innerHTML =
        result.results
          .map(
            (t) =>
              `<article class="task-plan"><a href="/${t.role}?workspace=${t.projectId}&view=tasks&task=${t.id}">${e(t.title)}</a><p>${e(t.project)} · ${e(t.status)}${t.due ? " · " + e(t.due) : ""}</p></article>`,
          )
          .join("") || "<p>No accessible tasks match.</p>";
    });
  }
  function importDialog() {
    const form = openDialog(
      "Import task rows",
      "CSV, spreadsheet or text-table PDF. Expected headers: Title, Description, Type, Status, Priority, Due date, Estimate hours, Tags, Work area.",
      `<label class="field" for="task-import-file">Source file</label><input id="task-import-file" type="file" accept=".csv,.xlsx,.pdf" class="input"><div id="task-import-preview" role="status"></div>`,
    );
    form.querySelector("input").onchange = guard(async (ev) => {
      const file = ev.target.files[0];
      if (!file) return;
      if (file.size > 2097152) throw new Error("Choose a file under 2 MB.");
      const { parseFile } = await import("/vendor/import-parser.js"),
        parsed = await parseFile(file),
        index = Object.fromEntries(
          parsed.headers.map((h, i) => [h.trim().toLowerCase(), i]),
        );
      if (index.title === undefined)
        throw new Error("Add a Title column to this file.");
      const pick = (r, key) => r.values[index[key]] || "",
        tasks = parsed.rows.map((r) => ({
          title: pick(r, "title"),
          description: pick(r, "description"),
          type: pick(r, "type") || "Task",
          status: pick(r, "status") || "To do",
          priority: pick(r, "priority") || "Normal",
          due: pick(r, "due date"),
          estimate: Number(pick(r, "estimate hours") || 0),
          tags: pick(r, "tags")
            .split(";")
            .map((s) => s.trim())
            .filter(Boolean),
          area: pick(r, "work area"),
        }));
      if (!tasks.length || tasks.length > 100)
        throw new Error("Import between 1 and 100 tasks at a time.");
      const preview = form.querySelector("#task-import-preview");
      preview.innerHTML = `<p>${tasks.length} tasks. Review every row before adding.</p>${parsed.warning ? `<p>${e(parsed.warning)}</p>` : ""}<div class="task-import-list">${tasks.map((t) => `<p><strong>${e(t.title)}</strong> · ${e(t.status)} · ${e(t.priority)}${t.due ? " · " + e(t.due) : ""}</p>`).join("")}</div><label class="control-check"><input id="task-import-reviewed" type="checkbox">I checked the extracted rows.</label><button type="button" id="task-import-confirm" class="button primary" disabled>Add these tasks</button>`;
      preview.querySelector("input").onchange = (ev) =>
        (preview.querySelector("button").disabled = !ev.target.checked);
      preview.querySelector("button").onclick = guard(async (ev) => {
        ev.target.disabled = true;
        await api(base + "/tasks/import", "POST", {
          revision: data.revision,
          batchId: crypto.randomUUID(),
          tasks,
        });
        ctx.close();
        await load();
        notify("Task rows imported.");
      });
    });
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  if (start.updates) tab = "notices";
  await load();
  if (active() && start.task) detail(start.task);
  if (active() && start.add && enabled("enabled") && data.canAdd) editTask();
  return load;
}
export async function mountRequestPage(root) {
  const params = new URLSearchParams(location.search),
    project = params.get("project"),
    token = params.get("form"),
    base =
      "/api/public-requests/" +
      encodeURIComponent(project || "") +
      "/" +
      encodeURIComponent(token || "");
  root.innerHTML =
    '<main class="public-task-request"><p>Opening request form…</p></main>';
  try {
    const response = await fetch(base),
      data = await response.json();
    if (!response.ok)
      throw new Error(data.error || "Request form unavailable.");
    root.innerHTML = `<main class="public-task-request"><a href="/">WorkManaGVi</a><span class="eyebrow">SEND A WORK REQUEST</span><h1>${escape(data.name)}</h1><p>Describe what you need. Project tasks remain private.</p><form><label class="field" for="request-title">What needs doing?</label><input class="input" id="request-title" name="title" required maxlength="140"><label class="field" for="request-email">Reply email</label><input class="input" type="email" id="request-email" name="email" required maxlength="254"><label class="field" for="request-description">Details</label><textarea class="input" id="request-description" name="description" maxlength="4500"></textarea><p role="status"></p><button class="button primary" type="submit">Send request</button></form></main>`;
    root.querySelector("form").onsubmit = async (ev) => {
      ev.preventDefault();
      const form = ev.currentTarget,
        button = form.querySelector("button");
      button.disabled = true;
      try {
        const response = await fetch(base, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(Object.fromEntries(new FormData(form))),
          }),
          data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "Could not send request.");
        form.innerHTML =
          "<h2>Request received</h2><p>The project owner can review it now.</p>";
      } catch (error) {
        form.querySelector('[role="status"]').textContent = error.message;
        button.disabled = false;
      }
    };
  } catch (error) {
    root.innerHTML = `<main class="public-task-request"><h1>Request form unavailable</h1><p>${escape(error.message)}</p><a href="/">WorkManaGVi home</a></main>`;
  }
}
