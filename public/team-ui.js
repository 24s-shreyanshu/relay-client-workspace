import { showTime } from '/dates.js';

export const roleNames = { owner: 'Owner', admin: 'Admin', member: 'Member', viewer: 'Viewer', custom: 'Custom' };
export const roleHelp = {
  viewer: 'Can look at leads and tasks, and comment.',
  member: 'Can add and edit leads, and add tasks.',
  admin: 'Can also delete leads, change columns and manage people.',
};

export async function mountTeam(region, ctx) {
  const { api, escape: e, icon, notify, openDialog } = ctx, project = ctx.project(), base = 'workspaces/' + project.id;
  const manager = ctx.manages(), owner = project.role === 'owner';
  const [team, settings, invites] = await Promise.all([api(base + '/people'), manager ? api(base + '/settings') : null, manager ? api(base + '/invitations') : null]);
  if (!region.isConnected || ctx.project()?.id !== project.id) return;
  const again = () => mountTeam(region, ctx);
  const canChange = person => manager && person.role !== 'owner' && person.id !== team.me && (owner || person.role !== 'admin');
  const roleSelect = person => `<label class="visually-hidden" for="role-${person.id}">Role for ${e(person.name)}</label><select class="input" id="role-${person.id}" data-role-for="${person.id}">${person.role === 'custom' ? '<option value="custom" selected>Custom</option>' : ''}${['viewer', 'member', ...(owner ? ['admin'] : [])].map(role => `<option value="${role}" ${role === person.role ? 'selected' : ''}>${roleNames[role]}</option>`).join('')}</select>`;
  const online = person => person.live || person.id === team.me;
  const row = person => `<li><i class="live-dot ${online(person) ? 'on' : ''}"></i><div class="person-info"><strong>${e(person.name)}${person.id === team.me ? ' (you)' : ''}</strong><small>${person.email && person.email !== person.name ? e(person.email) + ' · ' : ''}${online(person) ? 'Online now' : 'Away'}</small></div><div class="person-tools">${canChange(person) ? `${roleSelect(person)}${owner ? `<button type="button" class="icon-button" data-team="limits" data-id="${person.id}" aria-label="Set limits for ${e(person.name)}" title="Set limits">${icon('sliders', 17)}</button>` : ''}<button type="button" class="icon-button" data-team="remove" data-id="${person.id}" aria-label="Remove ${e(person.name)}" title="Remove from project">${icon('trash', 17)}</button>` : `<span class="role-tag">${roleNames[person.role]}</span>`}</div></li>`;

  const waiting = manager ? invites.invitations.filter(invite => invite.state === 'pending' && Number(invite.expires) > Date.now()) : [];
  const joining = manager ? `<section class="home-panel" aria-labelledby="invite-title"><h2 id="invite-title">Add people</h2>
    <div class="invite-way"><h3>Send everyone the same link</h3><p>${settings.sharedJoin ? project.hasPassword ? 'People open the link, sign in with Google and type the project password.' : 'Set a password first, then share the link.' : 'Joining with a password is off. Invite people one by one below.'}</p>
      ${settings.sharedJoin ? `<div class="copy-field"><span>${e(ctx.joinUrl())}</span><button type="button" class="button secondary" data-team="copy-link">${icon('copy', 16)} Copy link</button></div>
      <div class="workflow-buttons">${ctx.knowsPassword() ? `<button type="button" class="button primary" data-team="copy-invite">${icon('copy', 16)} Copy link and password</button>` : ''}${owner ? `<button type="button" class="button secondary" data-team="password">${project.hasPassword ? 'Change password' : 'Set password'}</button>` : ''}</div>
      <label class="field" for="join-role">People who join this way start as</label><select class="input" id="join-role">${['viewer', 'member'].map(role => `<option value="${role}" ${settings.joinRole === role ? 'selected' : ''}>${roleNames[role]}: ${roleHelp[role].toLowerCase()}</option>`).join('')}</select><p class="field-hint">This does not change people who are already here.</p>` : ''}
      <button type="button" class="link-button" data-team="shared">${settings.sharedJoin ? 'Turn off joining with a password' : 'Turn on joining with a password'}</button></div>
    <div class="invite-way"><h3>Invite one person</h3><p>Only the Google email you type can use the link.</p><button type="button" class="button secondary" data-team="invite">${icon('plus', 16)} Invite by email</button><div id="invite-result" role="status"></div>
      ${waiting.map(invite => `<div class="invite-row"><div><strong>${e(invite.email)}</strong><small>${invite.role ? roleNames[invite.role] : 'Custom'} · works until ${e(showTime(Number(invite.expires)))}</small></div><button type="button" class="button secondary" data-team="cancel-invite" data-id="${invite.id}">Cancel</button></div>`).join('')}</div>
  </section>` : '';
  region.innerHTML = `<div class="team-page"><section class="home-panel" aria-labelledby="people-title"><h2 id="people-title">People <span class="count">${team.people.length}</span></h2><ul class="people-rows">${team.people.map(row).join('')}</ul>
    ${manager ? `<dl class="role-guide">${Object.entries(roleHelp).map(([role, text]) => `<div><dt>${roleNames[role]}</dt><dd>${text}</dd></div>`).join('')}${team.people.some(person => person.role === 'custom') ? '<div><dt>Custom</dt><dd>Has limits that were set by hand. Choose a role to remove the limits.</dd></div>' : ''}</dl>` : ''}</section>${joining}</div>`;

  region.onchange = async event => {
    const { roleFor } = event.target.dataset;
    if (roleFor) {
      const person = team.people.find(item => item.id === roleFor), role = event.target.value;
      event.target.disabled = true;
      try { await api(`${base}/roles/${roleFor}`, 'PUT', { role }); notify(`${person.name} is now ${role === 'admin' ? 'an' : 'a'} ${roleNames[role]}.`); }
      catch (error) { notify(error.message); }
      await again();
      region.querySelector(`#role-${CSS.escape(roleFor)}`)?.focus();
    }
    if (event.target.id === 'join-role') {
      try { await api(base + '/settings', 'PUT', { joinRole: event.target.value }); notify('Saved.'); }
      catch (error) { notify(error.message); await again(); }
    }
  };
  region.onclick = event => {
    const button = event.target.closest('[data-team]');
    if (!button) return;
    const { team: action, id } = button.dataset, person = team.people.find(item => item.id === id);
    if (action === 'copy-link') return ctx.copy(ctx.joinUrl(), 'Link copied.');
    if (action === 'copy-invite') return ctx.copyInvite();
    if (action === 'password') return ctx.passwordDialog();
    if (action === 'limits') return ctx.go('settings', { tab: 'access', member: id });
    if (action === 'remove') return openDialog(`Remove ${person.name}?`, 'They lose access now. Their work stays. To come back they need a new invitation from you.', '', 'Remove', async () => { await api(`${base}/members/${id}`, 'DELETE', {}); ctx.close(); await again(); notify('Removed from the project.'); }, { danger: true });
    if (action === 'cancel-invite') return openDialog('Cancel this invitation?', 'The link will stop working.', '', 'Cancel invitation', async () => { await api(`${base}/invitations/${id}`, 'DELETE', {}); ctx.close(); await again(); });
    if (action === 'shared') return openDialog(settings.sharedJoin ? 'Turn off joining with a password?' : 'Turn on joining with a password?', settings.sharedJoin ? 'New people will need an invitation by email. Nobody loses access.' : 'Anyone with the project ID and password can join.', '', settings.sharedJoin ? 'Turn off' : 'Turn on', async () => { await api(base + '/settings', 'PUT', { sharedJoin: !settings.sharedJoin }); ctx.close(); await again(); });
    if (action === 'invite') openDialog('Invite by email', '', `<label class="field" for="invite-email">Their Google email</label><input id="invite-email" class="input" name="email" type="email" maxlength="254" required autofocus><label class="field" for="invite-role">Role</label><select id="invite-role" class="input" name="role">${['member', 'viewer', ...(owner ? ['admin'] : [])].map(role => `<option value="${role}">${roleNames[role]}: ${roleHelp[role].toLowerCase()}</option>`).join('')}</select><label class="field" for="invite-days">Link works for</label><select id="invite-days" class="input" name="days"><option value="7">7 days</option><option value="3">3 days</option><option value="1">1 day</option></select>`, 'Create link', async form => {
      const result = await api(base + '/invitations', 'POST', { email: form.elements.email.value, days: Number(form.elements.days.value), role: form.elements.role.value });
      ctx.close(); await again();
      const link = location.origin + '/workspaces?invite=' + result.token, target = region.querySelector('#invite-result');
      target.innerHTML = `<div class="new-invite"><label class="field" for="created-invite">Copy this link and send it yourself. It is shown only once.</label><div class="copy-field"><input id="created-invite" class="input" readonly value="${e(link)}"><button type="button" class="button primary">${icon('copy', 16)} Copy</button></div></div>`;
      target.querySelector('input').select();
      target.querySelector('button').onclick = () => ctx.copy(link, 'Link copied.');
    });
  };
}
