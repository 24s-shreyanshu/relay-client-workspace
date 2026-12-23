import { showTime } from '/dates.js';
import { roleNames, roleHelp } from '/team-ui.js';

export function createWorkflows(ctx) {
  const { api, escape: e, openDialog, notify } = ctx;
  const base = () => 'workspaces/' + ctx.project().id;
  const button = (text, action, id = '', style = 'secondary') => `<button type="button" class="button ${style}" data-flow="${action}" data-id="${id}">${text}</button>`;
  const states = { pending: 'Waiting', approved: 'Approved', rejected: 'Not approved', clarification: 'Question asked' };

  // Changes that people with limited access asked for.
  async function mountSuggestions(region) {
    const id = ctx.project().id, data = await api(base() + '/reviews');
    if (!region.isConnected || ctx.project()?.id !== id) return;
    const step = (name, before, after) => (before || '') === (after || '') ? '' : `<div><strong>${name}</strong><del>${e(before || 'Empty')}</del><ins>${e(after || 'Empty')}</ins></div>`;
    region.innerHTML = data.reviews.map(review => `<article class="review-card"><header><span class="workflow-badge">${states[review.state] || e(review.state)}</span><h2>${e(review.label || 'Lead')}</h2><p>${e(review.actor)} · ${e(showTime(review.createdAt))}</p></header><div class="review-diffs">${review.kind === 'record' ? review.changes.map(change => step(e(change.field), change.before, change.after)).join('') : step('Status', review.before?.stage, review.after.stage) + step('Next step', review.before?.nextAction, review.after.nextAction) + step('Due', review.before?.due, review.after.due)}</div><p><strong>Reason:</strong> ${e(review.reason)}</p>${review.evidence ? `<a href="${e(review.evidence)}" target="_blank" rel="noopener noreferrer">Open the link they added</a>` : ''}${review.reviewNote ? `<p class="review-note"><strong>Reply:</strong> ${e(review.reviewNote)}</p>` : ''}<footer>${data.isOwner && review.state === 'pending' ? button('Approve', 'approve', review.id, 'primary') + button('Ask a question', 'clarify', review.id) + button('Do not approve', 'reject', review.id) : !data.isOwner && review.state === 'clarification' ? button('Reply', 'resubmit', review.id) : ''}</footer></article>`).join('') || `<p class="panel-empty">${data.isOwner ? 'No suggestions. When someone with limited access changes a lead that needs approval, it shows here.' : 'You have not suggested any changes.'}</p>`;
    region.onclick = event => {
      const pressed = event.target.closest('[data-flow]');
      if (!pressed) return;
      const review = data.reviews.find(item => item.id === pressed.dataset.id), action = pressed.dataset.flow, reply = action === 'resubmit';
      openDialog({ resubmit: 'Reply', approve: 'Approve this change?', reject: 'Do not approve?', clarify: 'Ask a question' }[action], action === 'approve' ? 'The change is saved to the lead.' : '', `<label class="field" for="review-note">${reply ? 'Your answer' : action === 'approve' ? 'Note (optional)' : 'Message'}</label><textarea class="input" id="review-note" name="note" maxlength="1000" ${action === 'approve' ? '' : 'required'}>${reply ? e(review.reason) : ''}</textarea>${reply ? `<label class="field" for="review-evidence">Link (optional)</label><input class="input" id="review-evidence" name="evidence" type="url" value="${e(review.evidence || '')}">` : ''}`, action === 'approve' ? 'Approve' : 'Send', async form => {
        await api(base() + '/reviews/' + review.id, 'PATCH', { revision: review.revision, action, note: form.elements.note.value, reason: form.elements.note.value, evidence: form.elements.evidence?.value || '' });
        ctx.close(); await ctx.reload(); await mountSuggestions(region); notify('Saved.');
      });
    };
  }

  async function invitation() {
    const token = new URLSearchParams(location.search).get('invite'), region = document.querySelector('#hub-invitation');
    if (!/^[a-f0-9]{64}$/.test(token || '') || !region) return;
    try {
      const data = await api('account/invitations/' + token);
      const access = data.role ? `You will join as ${data.role === 'admin' ? 'an' : 'a'} ${roleNames[data.role]}. ${roleHelp[data.role]}` : data.initialView === 'all' ? 'You will be able to see every lead.' : 'The owner will choose which leads you can see after you join.';
      region.innerHTML = `<section class="workflow-panel"><p class="eyebrow">YOU ARE INVITED</p><h2>${e(data.name)}</h2><p>${e(access)}</p>${button('Join this project', 'accept', '', 'primary')}</section>`;
      region.querySelector('button').onclick = async event => {
        const pressed = event.currentTarget;
        pressed.disabled = true;
        try { const joined = await api('account/invitations/' + token + '/accept', 'POST', {}); location.assign('/mediator?workspace=' + joined.id); }
        catch (error) { notify(error.message); pressed.disabled = false; }
      };
    } catch (error) { region.innerHTML = `<p class="form-error" role="alert">${e(error.message)}</p>`; }
  }

  function control(form, person, data) {
    const view = person.view || { columnIds: data.columns.map(column => column.id), rowMode: 'all', rowIds: [] }, review = person.review || { mode: 'off', columnIds: [], pipeline: false };
    const extra = document.createElement('div');
    const boxes = (name, chosen) => data.columns.map(column => `<label class="control-check"><input type="checkbox" name="${name}" value="${column.id}" ${chosen.includes(column.id) ? 'checked' : ''}>${e(column.name)}</label>`).join('');
    extra.innerHTML = `<fieldset class="control-fieldset"><legend>What they can see</legend><p>Anything not chosen here is never sent to this person.</p><div class="control-columns">${boxes('viewColumns', view.columnIds)}</div><label class="field" for="view-mode">Leads they can see</label><select class="input" id="view-mode" name="viewMode"><option value="all" ${view.rowMode === 'all' ? 'selected' : ''}>All leads, also new ones</option><option value="selected" ${view.rowMode === 'selected' ? 'selected' : ''}>Only the leads chosen below</option></select><div class="control-rows">${data.rows.map(row => `<label class="control-check"><input type="checkbox" name="viewRows" value="${row.id}" ${view.rowIds.includes(row.id) ? 'checked' : ''}><span>${row.index}. ${e(row.label)}</span></label>`).join('')}</div></fieldset><fieldset class="control-fieldset"><legend>Approval</legend><label class="field" for="review-mode">Changes that need approval</label><select class="input" id="review-mode" name="reviewMode"><option value="off" ${review.mode === 'off' ? 'selected' : ''}>Only Won and Lost</option><option value="all" ${review.mode === 'all' ? 'selected' : ''}>Every change</option><option value="selected" ${review.mode === 'selected' ? 'selected' : ''}>Won, Lost and the columns chosen below</option></select><div class="control-columns">${boxes('reviewColumns', review.columnIds)}</div><label class="control-check"><input type="checkbox" name="pipeline" ${review.pipeline ? 'checked' : ''}> Can update the next step and due date of leads given to them</label></fieldset>`;
    form.querySelector('.control-save').before(extra);
  }
  function controlValues(form) {
    const selected = name => [...form.querySelectorAll(`[name="${name}"]:checked`)].map(input => input.value);
    return { view: { columnIds: selected('viewColumns'), rowMode: form.elements.viewMode.value, rowIds: selected('viewRows') }, review: { mode: form.elements.reviewMode.value, columnIds: selected('reviewColumns'), pipeline: form.elements.pipeline.checked } };
  }
  return { mountSuggestions, invitation, control, controlValues };
}
