import { showTime } from '/dates.js';
import { roleNames } from '/team-ui.js';

const actions = {
  record_updated: 'updated', pipeline_updated: 'updated', leads_added: 'added', leads_deleted: 'deleted', role_changed: 'changed the role of', edit_scope_changed: 'changed the limits of',
  edit_access_granted: 'allowed editing for', edit_access_revoked: 'stopped editing for', member_revoked: 'removed', suggestion_approved: 'approved a change to', revision_restored: 'put back old values:',
};
const shown = value => value ? roleNames[value] || value : 'Empty';
const fields = (changes, e) => `<div class="review-diffs">${changes.map(change => `<div><strong>${e(change.field)}</strong><del>${e(shown(change.before))}</del><ins>${e(shown(change.after))}</ins></div>`).join('')}</div>`;

export async function mountSettings(region, ctx) {
  const { api, escape: e, icon, notify, openDialog } = ctx, project = ctx.project(), base = 'workspaces/' + project.id;
  const { sources } = await api(base + '/sources');
  if (!region.isConnected || ctx.project()?.id !== project.id) return;
  const line = (title, text, action, label) => `<div class="setting-row"><div><h2>${title}</h2><p>${text}</p></div><button type="button" class="button secondary" data-setting="${action}">${label}</button></div>`;
  region.innerHTML = `<section class="home-panel settings-list">
    ${project.role === 'owner' ? line('Project name', `Now called “${e(project.name)}”. Project ID: ${e(project.code)}`, 'rename', 'Rename') : ''}
    ${line('Lead columns', `${project.columns.length} columns: ${e(project.columns.map(column => column.name).join(', '))}`, 'columns', 'Edit columns')}
    ${line('People', 'Invite people, choose roles or change the project password.', 'team', 'Open Team')}
  </section>
  <section class="home-panel"><h2>Original files</h2><p class="field-hint">Files you added leads from. Only the owner and admins can download them.</p>${sources.map(file => `<div class="invite-row"><div><strong>${e(file.filename)}</strong><small>${Math.ceil(file.size / 1024)} KB</small></div><button type="button" class="button secondary" data-setting="download" data-id="${file.id}">Download</button></div>`).join('') || '<p class="panel-empty">No files yet.</p>'}</section>`;
  region.onclick = async event => {
    const button = event.target.closest('[data-setting]');
    if (!button) return;
    const action = button.dataset.setting;
    if (action === 'columns') return ctx.layoutDialog();
    if (action === 'team') return ctx.go('team');
    if (action === 'rename') return openDialog('Rename project', 'Everyone in the project sees the new name. The project ID stays the same.', `<label class="field" for="new-name">Project name</label><input class="input" id="new-name" name="name" required maxlength="80" value="${e(project.name)}" autofocus>`, 'Save', async form => {
      await api('account/projects/' + project.id, 'PATCH', { name: form.elements.name.value, expectedName: project.name });
      await ctx.reload(); ctx.close(); ctx.render(); notify('Project renamed.');
    });
    if (action === 'download') {
      button.disabled = true;
      try {
        const file = await api(`${base}/sources/${button.dataset.id}`), bytes = Uint8Array.from(atob(file.base64), character => character.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type: file.mime })), link = document.createElement('a');
        link.href = url; link.download = file.filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
      } catch (error) { notify(error.message); } finally { button.disabled = false; }
    }
  };
}

export async function mountHistory(region, ctx) {
  const { api, escape: e, notify, openDialog } = ctx, project = ctx.project(), base = 'workspaces/' + project.id;
  const [{ history }, { changes }] = await Promise.all([api(base + '/history'), api(base + '/people')]);
  if (!region.isConnected || ctx.project()?.id !== project.id) return;
  region.innerHTML = `<section class="home-panel"><h2>Changes you can undo</h2>${history.map(item => `<article class="change-row"><div><strong>${e(item.label)}</strong><small>${e(item.actor)} · ${e(showTime(item.createdAt))}${item.reverted ? ' · Undone' : ''}</small></div>${fields(item.changes, e)}${item.reverted ? '' : `<button type="button" class="button secondary" data-restore="${item.id}">Undo this change</button>`}</article>`).join('') || '<p class="panel-empty">No lead has been changed yet.</p>'}</section>
    <section class="home-panel"><h2>Latest activity</h2>${changes.length ? `<ol class="activity-list">${changes.map(change => `<li><p><strong>${e(change.actor)}</strong> ${actions[change.kind] || 'changed'} ${e(change.label)}</p><small>${e(showTime(change.createdAt))}</small>${change.details.length ? `<details><summary>See what changed</summary>${fields(change.details, e)}</details>` : ''}</li>`).join('')}</ol>` : '<p class="panel-empty">Nothing yet.</p>'}</section>`;
  region.onclick = event => {
    const button = event.target.closest('[data-restore]');
    if (!button) return;
    openDialog('Undo this change?', 'The old values come back. If someone changed the lead again after this, nothing is overwritten.', '', 'Undo change', async () => {
      await api(`${base}/history/${button.dataset.restore}`, 'POST', { reason: 'Undone' });
      ctx.close(); await ctx.reload(); await mountHistory(region, ctx); notify('The old values are back.');
    });
  };
}
