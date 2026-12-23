import { finished, leadStatuses, statusColour } from '/lead-status.js';
import { dueLabel, isLate, today } from '/dates.js';

// The first screen: what needs help, what I should do next, and what the team is doing.
export async function mountHome(region, ctx) {
  const { api, escape: e, icon } = ctx, project = ctx.project(), base = 'workspaces/' + project.id;
  const [planning, leads, team] = await Promise.all([api(base + '/planning'), api(base + '/pipeline'), api(base + '/people')]);
  if (!region.isConnected || ctx.project()?.id !== project.id) return;
  const tasksOn = planning.settings.enabled && !planning.settings.archived, me = planning.me;
  const tasks = tasksOn ? planning.tasks.filter(task => !task.archived) : [];
  const open = tasks.filter(task => task.status !== 'Done');
  const nameOf = id => id === me ? 'You' : (team.people.find(person => person.id === id) || planning.members.find(person => person.id === id))?.name || 'A teammate';
  const taskLink = (task, text = task.title) => `<button type="button" class="link-button" data-open-task="${task.id}">${e(text)}</button>`;
  const badge = status => `<span class="status-pill ${statusColour(status)}">${e(status)}</span>`;

  const help = open.filter(task => task.help);
  const helpPanel = help.length ? `<section class="help-panel" aria-labelledby="help-title"><h2 id="help-title">${icon('hand', 20)} Needs help</h2><ul>${help.map(task => `<li><div><strong>${e(nameOf(task.help.by))}</strong> ${task.help.by === me ? 'need' : 'needs'} help with ${taskLink(task)}${task.help.message ? `<p>“${e(task.help.message)}”</p>` : ''}</div><button type="button" class="button secondary" data-open-task="${task.id}">${task.help.by === me ? 'Open' : 'Reply'}</button></li>`).join('')}</ul></section>` : '';

  const myTasks = open.filter(task => task.assignee === me);
  const myLeads = leads.rows.filter(lead => lead.assignee === me && !lead.complete && !finished(lead.stage));
  const mine = [
    ...myTasks.map(task => ({ due: task.due, html: due => `<li><span class="work-kind">${icon('check', 15)} Task</span><div>${taskLink(task)}<small>${e(task.status)}${due}</small></div></li>` })),
    ...myLeads.map(lead => ({ due: lead.due, html: due => `<li><span class="work-kind lead">${icon('table', 15)} Lead</span><div><button type="button" class="link-button" data-open-lead="${lead.rowId}">${e(lead.label)}</button><small>${e(lead.nextAction || lead.stage)}${due}</small></div></li>` })),
  ].sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const due = date => date ? ` · <span class="${isLate(date) ? 'late' : ''}">${e(dueLabel(date))}</span>` : '';
  const myWork = `<section class="home-panel" aria-labelledby="mine-title"><h2 id="mine-title">My work <span class="count">${mine.length}</span></h2>${mine.length ? `<ul class="work-list">${mine.slice(0, 12).map(item => item.html(due(item.due))).join('')}</ul>${mine.length > 12 ? `<p class="field-hint">And ${mine.length - 12} more in Leads and Tasks.</p>` : ''}` : `<p class="panel-empty">Nothing is assigned to you. ${ctx.addsLeads() ? 'Take a free lead or add a task to get started.' : 'Work given to you will show here.'}</p>`}</section>`;

  const now = today();
  const people = [...team.people].sort((a, b) => Number(b.id === me) - Number(a.id === me) || Number(b.live) - Number(a.live));
  const teamRows = people.map(person => {
    const doing = open.filter(task => task.assignee === person.id && task.status !== planning.settings.steps[0]);
    const next = doing.length ? [] : open.filter(task => task.assignee === person.id).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999')).slice(0, 1);
    const done = tasks.filter(task => task.assignee === person.id && task.completedAt && today(task.completedAt) === now);
    const active = leads.rows.filter(lead => lead.assignee === person.id && !lead.complete && !finished(lead.stage)).length;
    const list = (label, items) => items.length ? `<p><span>${label}</span> ${items.slice(0, 3).map(task => taskLink(task)).join(', ')}${items.length > 3 ? ` and ${items.length - 3} more` : ''}</p>` : '';
    return `<li><div class="team-name"><i class="live-dot ${person.live || person.id === me ? 'on' : ''}" title="${person.live || person.id === me ? 'Online now' : 'Away'}"></i><strong>${e(person.name)}${person.id === me ? ' (you)' : ''}</strong></div><div class="team-doing">${list('Doing:', doing)}${list('Next:', next)}${list('Done today:', done)}${active ? `<p><span>Leads:</span> ${active} open</p>` : ''}${doing.length || next.length || done.length || active ? '' : '<p class="quiet">No open work</p>'}</div></li>`;
  }).join('');
  const teamPanel = `<section class="home-panel" aria-labelledby="team-title"><h2 id="team-title">Team today</h2><ul class="team-list">${teamRows}</ul>${tasksOn ? '' : `<p class="field-hint">Tasks are off for this project, so only leads are shown.${planning.isOwner ? '' : ' Ask the owner to turn them on.'}</p>${planning.isOwner ? '<button type="button" class="button secondary" data-go="tasks">Turn on tasks</button>' : ''}`}</section>`;

  const counts = new Map();
  for (const lead of leads.rows) if (lead.stage) counts.set(lead.stage, (counts.get(lead.stage) || 0) + 1);
  const statuses = [...leadStatuses, ...[...counts.keys()].filter(status => !leadStatuses.includes(status))];
  const leadPanel = counts.size ? `<section class="home-panel lead-counts" aria-labelledby="leads-title"><h2 id="leads-title">Leads <span class="count">${leads.rows.length}</span></h2><div>${statuses.map(status => `<button type="button" data-lead-status="${e(status)}">${badge(status)}<strong>${counts.get(status) || 0}</strong></button>`).join('')}</div></section>` : '';

  const steps = [
    ['Add your leads', project.rows.length > 0, 'Paste rows from Excel, or add them one by one.', 'Paste leads', 'data-go="leads" data-tab="add"'],
    ['Bring in your team', team.people.length > 1, 'Send a link so people can join this project.', 'Invite people', 'data-go="team"'],
    ['Add the first task', tasks.length > 0, 'Write what needs doing and choose who does it.', 'Add a task', 'data-go="tasks" data-new="1"'],
  ];
  const setup = ctx.manages() && steps.some(step => !step[1]) ? `<section class="setup-panel" aria-labelledby="setup-title"><h2 id="setup-title">Set up your project</h2><ol>${steps.map(([title, done, text, label, attributes]) => `<li class="${done ? 'done' : ''}"><span class="setup-mark">${done ? icon('check', 15) : ''}</span><div><strong>${title}</strong><p>${done ? 'Done' : text}</p></div>${done ? '' : `<button type="button" class="button secondary" ${attributes}>${label}</button>`}</li>`).join('')}</ol></section>` : '';
  region.innerHTML = `<div id="home-pending"></div>${helpPanel}${setup}<div class="home-grid">${myWork}${teamPanel}</div>${leadPanel}`;
  region.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { openTask, openLead, leadStatus, go, tab, new: add } = button.dataset;
    if (openTask) ctx.go('tasks', { task: openTask });
    if (openLead) ctx.go('leads', { tab: 'board', lead: openLead });
    if (leadStatus) ctx.go('leads', { status: leadStatus });
    if (go) ctx.go(go, { tab, add: Boolean(add) });
  };
}
