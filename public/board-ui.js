import { finished, statusChoices, statusColour } from '/lead-status.js';
import { dueLabel, isLate, today } from '/dates.js';
import { celebrate } from '/won.js';

// Who works on each lead, the next step and the due date. The table and the board share it.
export async function loadLeads(ctx) {
  const project = ctx.project(), data = await ctx.api(`workspaces/${project.id}/pipeline`);
  return { ...data, projectId: project.id, byId: new Map(data.rows.map(lead => [lead.rowId, lead])) };
}
export const canWorkOn = (data, lead) => data.isOwner || data.role === 'member' || data.role === 'custom' && data.canManage && lead.assignee === data.me;
export const canTake = (data, lead) => !lead.assignee && (data.isOwner || data.role === 'member');
export const personName = (data, id) => !id ? 'Nobody yet' : id === data.me ? 'You' : data.people.find(person => person.id === id)?.name || 'A teammate';

export async function saveLead(ctx, lead, changes) {
  const { rowId, version, rowVersion, stage, assignee, due, nextAction, complete } = lead;
  const saved = await ctx.api(`workspaces/${ctx.project().id}/pipeline/${rowId}`, 'PUT', { version, rowVersion, stage, assignee, due, nextAction, complete, ...changes });
  await ctx.reload();
  ctx.notify(saved.state === 'pending' ? 'Sent to the owner for approval.' : 'Saved.');
  // Let a saving dialog close before attaching the celebration.
  if (saved.state !== 'pending' && changes.stage === 'Won' && stage !== 'Won') requestAnimationFrame(() => celebrate(lead.label));
}

export function openLead(ctx, data, lead, done, preset = {}) {
  const { escape: e } = ctx, custom = data.role === 'custom', value = { ...lead, ...preset };
  const people = data.isOwner ? data.people : data.people.filter(person => person.id === data.me || person.id === lead.assignee);
  const canAssign = data.isOwner || data.role === 'member' && (!lead.assignee || lead.assignee === data.me);
  ctx.openDialog(lead.label, '', `
    ${lead.stage ? `<label class="field" for="lead-status">Status</label><select class="input" id="lead-status" name="stage">${statusChoices(value.stage).map(status => `<option ${status === value.stage ? 'selected' : ''}>${e(status)}</option>`).join('')}</select>${lead.earlierStage ? `<p class="field-hint">Older status of this lead: “${e(lead.earlierStage)}”.</p>` : ''}` : ''}
    <label class="field" for="lead-person">Who works on it</label><select class="input" id="lead-person" name="assignee" ${canAssign ? '' : 'disabled'}><option value="">Nobody yet</option>${people.map(person => `<option value="${person.id}" ${person.id === value.assignee ? 'selected' : ''}>${e(person.name)}${person.id === data.me ? ' (you)' : ''}</option>`).join('')}</select>
    <label class="field" for="lead-next">Next step</label><textarea class="input" id="lead-next" name="nextAction" maxlength="500" placeholder="e.g. Call back about the price">${e(value.nextAction)}</textarea>
    <label class="field" for="lead-due">Do it by</label><input class="input" type="date" id="lead-due" name="due" value="${e(value.due)}">
    <label class="control-check"><input type="checkbox" name="complete" ${value.complete ? 'checked' : ''}> Next step is done</label>
    ${custom ? '<label class="field" for="lead-reason">Reason for the change</label><textarea id="lead-reason" class="input" name="reason" maxlength="1000"></textarea><p class="field-hint">Needed when the owner must approve the change. Won and Lost always need approval.</p>' : ''}`, 'Save', async form => {
    await saveLead(ctx, lead, { stage: form.elements.stage?.value ?? lead.stage, assignee: canAssign ? form.elements.assignee.value : lead.assignee, due: form.elements.due.value, nextAction: form.elements.nextAction.value, complete: form.elements.complete.checked, ...(custom && { reason: form.elements.reason.value }) });
    ctx.close();
    await done();
  });
}

const boardState = { projectId: '', filter: 'all', search: '', more: {} };
export async function mountBoard(region, ctx, options = {}) {
  const { escape: e, icon, notify } = ctx, project = ctx.project();
  if (boardState.projectId !== project.id) Object.assign(boardState, { projectId: project.id, filter: 'all', search: '', more: {} });
  let data = await loadLeads(ctx);
  const active = () => region.isConnected && ctx.project()?.id === project.id;
  if (!active()) return;
  const again = async () => { data = await loadLeads(ctx); if (active()) paint(); };
  const filters = [['all', 'All leads'], ['mine', 'My leads'], ['free', 'Free leads'], ['late', 'Late'], ['today', 'Due today']];
  const matches = lead => ({ all: true, mine: lead.assignee === data.me, free: !lead.assignee && !finished(lead.stage), late: isLate(lead.due) && !lead.complete && !finished(lead.stage), today: lead.due === today() && !lead.complete })[boardState.filter]
    && (!boardState.search || [lead.label, lead.nextAction, personName(data, lead.assignee)].join(' ').toLowerCase().includes(boardState.search.toLowerCase()));

  function card(lead) {
    const can = canWorkOn(data, lead), open = !lead.complete && !finished(lead.stage);
    return `<article class="lead-card" data-card="${lead.rowId}" ${can ? 'draggable="true"' : ''}>${can ? `<button type="button" class="link-button" data-lead="${lead.rowId}">${e(lead.label)}</button>` : `<strong>${e(lead.label)}</strong>`}${lead.nextAction ? `<p>${lead.complete ? icon('check', 14) + ' ' : ''}${e(lead.nextAction)}</p>` : ''}<small>${e(personName(data, lead.assignee))}${lead.due && open ? ` · <span class="${isLate(lead.due) ? 'late' : ''}">${e(dueLabel(lead.due))}</span>` : ''}</small>${can ? `<div class="lead-card-tools"><select class="input" data-move="${lead.rowId}" aria-label="Status of ${e(lead.label)}">${statusChoices(lead.stage).map(status => `<option ${status === lead.stage ? 'selected' : ''}>${e(status)}</option>`).join('')}</select>${canTake(data, lead) ? `<button type="button" class="button secondary" data-take="${lead.rowId}">Take</button>` : ''}</div>` : ''}</article>`;
  }
  function paintColumns() {
    const rows = data.rows.filter(matches), extra = [...new Set(data.rows.map(lead => lead.stage))].filter(status => status && !data.stages.includes(status));
    region.querySelector('#lead-columns').innerHTML = [...data.stages, ...extra].map(status => {
      const list = rows.filter(lead => lead.stage === status), limit = boardState.more[status] || 30;
      return `<section class="lead-column" data-drop="${e(status)}"><header><h2 class="status-pill ${statusColour(status)}">${e(status)}</h2><span>${list.length}</span></header>${list.slice(0, limit).map(card).join('')}${list.length > limit ? `<button type="button" class="button secondary" data-more="${e(status)}">Show more</button>` : ''}${list.length ? '' : '<p class="quiet">No leads</p>'}</section>`;
    }).join('');
  }
  function paint() {
    if (data.rows.length && data.rows.every(lead => !lead.stage)) { region.innerHTML = '<p class="panel-empty">You cannot see the status of leads in this project. Ask the owner to update your access.</p>'; return; }
    region.innerHTML = `<div class="board-tools"><div class="chips" role="group" aria-label="Show">${filters.map(([key, label]) => `<button type="button" data-filter="${key}" aria-pressed="${boardState.filter === key}">${label}</button>`).join('')}</div><label class="search">${icon('search', 17)}<input type="search" id="board-search" placeholder="Search leads" aria-label="Search leads" value="${e(boardState.search)}"></label></div><div class="lead-columns" id="lead-columns" tabindex="0" role="region" aria-label="Leads by status"></div>`;
    paintColumns();
  }
  const move = async (lead, status) => {
    if (!lead || lead.stage === status) return;
    // People with limits give a reason, so they use the full form.
    if (data.role === 'custom') { paintColumns(); return openLead(ctx, data, lead, again, { stage: status }); }
    try { await saveLead(ctx, lead, { stage: status }); } catch (error) { notify(error.message); }
    await again();
  };
  paint();
  region.oninput = event => { if (event.target.id === 'board-search') { boardState.search = event.target.value; paintColumns(); } };
  region.onchange = event => { if (event.target.dataset.move) { event.target.disabled = true; move(data.byId.get(event.target.dataset.move), event.target.value); } };
  region.onclick = async event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { lead, take, filter, more } = button.dataset;
    if (filter) { boardState.filter = filter; region.querySelectorAll('[data-filter]').forEach(item => item.setAttribute('aria-pressed', String(item.dataset.filter === filter))); paintColumns(); }
    if (more) { boardState.more[more] = (boardState.more[more] || 30) + 100; paintColumns(); }
    if (lead) openLead(ctx, data, data.byId.get(lead), again);
    if (take) { button.disabled = true; try { await saveLead(ctx, data.byId.get(take), { assignee: data.me }); } catch (error) { notify(error.message); } await again(); }
  };
  region.ondragstart = event => { const id = event.target.closest?.('[data-card]')?.dataset.card; if (id) event.dataTransfer.setData('text/plain', id); };
  region.ondragover = event => { const column = event.target.closest('[data-drop]'); if (column) event.preventDefault(); };
  region.ondrop = event => { const column = event.target.closest('[data-drop]'); if (!column) return; event.preventDefault(); const lead = data.byId.get(event.dataTransfer.getData('text/plain')); if (lead && canWorkOn(data, lead)) move(lead, column.dataset.drop); };
  const wanted = options.lead && data.byId.get(options.lead);
  if (wanted && canWorkOn(data, wanted)) openLead(ctx, data, wanted, again);
  return again;
}
