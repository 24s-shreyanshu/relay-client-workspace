import { featureStrip, mountFeatureStrip } from '/feature-strip.js';
import { workflowShowcase, mountWorkflowShowcase } from '/workflow-showcase.js';
import { createWorkflows } from '/workflows.js';
import { prepareIdentity, googleSignIn, sendPhoneCode, identityError } from '/identity.js';
const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#toast');
const isMediator = location.pathname === '/mediator';
const isDeveloper = location.pathname === '/developer';
const isAccount = location.pathname === '/workspaces';
let identityEnabled = false;
let phoneIdentityEnabled = false;
const statuses = ['New', 'In progress', 'Awaiting review', 'Completed'];
const types = { text: 'Text', email: 'Email', phone: 'Phone', date: 'Date', status: 'Status' };
const perPage = 5;
const iconPaths = {
  phone: '<path d="M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a14 14 0 0 1-7-7l2-2-2-5Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20.5 13.2A8.5 8.5 0 0 1 10.8 3.5 8.5 8.5 0 1 0 20.5 13.2Z"/>',
  laptop: '<rect x="4" y="3" width="16" height="13" rx="1.5"/><path d="M4 16 2 21h20l-2-5M9 18h6"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  grid: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.2"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1.2"/><rect x="14" y="14" width="6.5" height="6.5" rx="1.2"/>',
  table: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M3 9.5h18M3 14.5h18M9 9.5v10"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  chevronLeft: '<path d="m15 6-6 6 6 6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  external: '<path d="M7 17 17 7M7 7h10v10"/>',
  folder: '<path d="M3 8a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  shield: '<path d="m12 22 2-1c3.5-1.8 6-5.2 6-9V5l-8-3-8 3v7c0 3.8 2.5 7.2 6 9l2 1Z"/><path d="m9 12 2 2 4-4"/>',
  user: '<circle cx="12" cy="8" r="3.4"/><path d="M5 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1"/>',
  users: '<path d="M3 20v-2a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4v2m5 0v-2a4 4 0 0 0-3-3.9M15 4.3a3.5 3.5 0 0 1 0 6.5"/><circle cx="9.5" cy="7.5" r="3.5"/>',
  clock: '<circle cx="12" cy="12" r="8.7"/><path d="M12 7.2v5l3.3 1.8"/>',
  review: '<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><rect x="8.5" y="2.5" width="7" height="4.5" rx="1"/><path d="M9 11h6m-6 4h6"/>',
  circleCheck: '<circle cx="12" cy="12" r="8.7"/><path d="m8.5 12 2.3 2.3 4.7-4.6"/>',
  link: '<path d="m10 13.7 4-4m-6.2 6.1-1.2 1.1a3.4 3.4 0 1 1-4.8-4.8l4.3-4.3a3.4 3.4 0 0 1 4.8 0m2.3.4 1.2-1.1a3.4 3.4 0 1 1 4.8 4.8l-4.3 4.3a3.4 3.4 0 0 1-4.8 0" transform="translate(1 0)"/>',
  search: '<circle cx="10.7" cy="10.7" r="5.7"/><path d="m15 15 4 4"/>',
  sliders: '<path d="M4 7h16M7.5 4.5v5M4 17h16m-3.5-2.5v5"/>',
  filter: '<path d="M4 6h16M7 12h10m-7 6h4"/>',
  pencil: '<path d="m13.5 6 4.5 4.5M4 20l4.8-1 10.3-10.3a1.8 1.8 0 0 0 0-2.5l-1.3-1.3a1.8 1.8 0 0 0-2.5 0L5 15.2 4 20Z"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  logout: '<path d="M11 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5m4-4 4-4-4-4m4 4H8"/>',
  eye: '<path d="M2.2 12c2.6-4 5.9-6 9.8-6s7.2 2 9.8 6c-2.6 4-5.9 6-9.8 6s-7.2-2-9.8-6Z"/><circle cx="12" cy="12" r="2.4"/>',
  eyeOff: '<path d="M3 3l18 18M9 6.4a10 10 0 0 1 3-.4c3.9 0 7.2 2 9.8 6-.8 1.3-1.8 2.4-2.8 3.3M6 7.8A17 17 0 0 0 2.2 12c2.6 4 5.9 6 9.8 6 1.6 0 3-.3 4.3-.9"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  trash: '<path d="M4 6h16M9 6V4h6v2m3 0-1 14H7L6 6m4 4v6m4-6v6"/>',
  arrowLeft: '<path d="M19 12H5m6-6-6 6 6 6"/>',
};

let workspaceCards = [];
let projects = [];
let project = null;
let section = isMediator ? 'clients' : 'overview';
let query = '';
let statusFilter = '';
let page = 1;
let selected = new Set();
let toastTimer;
let statusSavePending = false;
let presenceTracker = null;
let lastWorkspaceInput = Date.now();
let controlState = null;
const sharePasswords = new Map();

function icon(name, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name]}</svg>`;
}

function escape(value = '') {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function brand() {
  return '<span class="brand"><svg class="brand-mark" width="34" height="34" viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M12 18 22 46 32 26 42 46 52 18" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="18" r="2.5" fill="currentColor"/><circle cx="52" cy="18" r="2.5" fill="currentColor"/></svg><span class="brand-wordmark">Work<span class="brand-accent">ManaGVi</span></span></span>';
}

function themeSwitch() {
  const active = document.documentElement.dataset.theme || 'day';
  return `<div class="theme-switch" role="group" aria-label="Color theme">
    <button type="button" data-theme-choice="day" aria-pressed="${active === 'day'}">${icon('sun', 13)} Day</button>
    <button type="button" data-theme-choice="dark" aria-pressed="${active === 'dark'}">${icon('moon', 13)} Dark</button>
  </div>`;
}

function notify(message) {
  const dialogStatus = dialog.open && dialog.querySelector('.dialog-status');
  if (dialogStatus) {
    dialogStatus.hidden = false;
    dialogStatus.textContent = message;
    return;
  }
  clearTimeout(toastTimer);
  toast.innerHTML = icon('circleCheck') + '<span></span>';
  toast.querySelector('span').textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
}

async function api(path, method = 'GET', body) {
  const response = await fetch('/api/' + path, {
    method,
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok) {
    if (['edit_permission_required', 'edit_scope_required'].includes(data.code) && project) { project.canEdit = false;paintEditingPermission(); }
    if (data.code === 'session_expired' || data.code === 'google_signin_required' || data.code === 'authentication_required') {
      stopWorkspacePresence();
      project = null;
      projects = [];
      sharePasswords.clear();
      resetTable();
      if (dialog.open) dialog.close();
      dialog.replaceChildren();
      if (isAccount) renderAccountLogin(false, data.error);
      else if (isMediator) renderSignIn(data.error);
      else if (isDeveloper) renderDeveloperSignIn(false, data.error);
    }
    throw Object.assign(new Error(data.error), { status: response.status, code: data.code });
  }
  return data;
}

function updateProject(next) {
  project = next;
  if (!isMediator) {
    projects = projects.map(item => item.id === next.id ? next : item);
  }
}

function resetTable() {
  query = '';
  statusFilter = '';
  page = 1;
  selected.clear();
}

function routeKey() {
  return (isMediator ? 'mediator' : 'developer') + '/projects/' + project.id;
}

const navigation = [
  ['overview', 'grid', 'Overview'],
  ['clients', 'table', 'Client table'],
  ['access', 'lock', 'Project access'],
  ['control', 'sliders', 'Control'],
  ['work', 'grid', 'Tasks'],
  ['reviews', 'review', 'Reviews'],
  ['pipeline', 'grid', 'Lead pipeline'],
  ['today', 'clock', 'My work today'],
  ['history', 'clock', 'Change history'],
  ['import', 'table', 'Import leads'],
];

function sidebar() {
  const primaryKeys = isMediator ? ['clients','work','today'] : ['overview','clients','work','today'];
  const secondaryKeys = isMediator ? ['reviews','pipeline'] : ['reviews','pipeline','history','import'];
  const accessKeys = isMediator ? [] : ['control','access'];
  const navButton = key => { const [,symbol,label] = navigation.find(n=>n[0]===key);return `<button class="nav-link ${section===key?'active':''}" data-section="${key}" ${section===key?'aria-current="page"':''}>${icon(symbol)} <span>${label}</span></button>`; };
  const moreOpen = [...secondaryKeys,...accessKeys].includes(section);
  return `<aside class="sidebar" id="sidebar">
    <div class="sidebar-top">${brand()}<button class="mobile-close icon-button" aria-label="Close navigation" data-action="close-nav">${icon('x')}</button></div>
    <a class="nav-link workspace-home" href="/workspaces">${icon('grid', 17)} <span>All workspaces</span></a>
    ${isMediator ? '' : `<button class="button sidebar-create" data-action="create">${icon('plus', 18)} New project</button>`}
    ${project ? `<nav aria-label="Workspace">
      <p class="nav-label">WORKSPACE</p>
      ${primaryKeys.map(navButton).join('')}
      <details class="workspace-more" ${moreOpen?'open':''}>
        <summary class="nav-link nav-disclosure">${icon('more')}<span>More tools</span>${icon('chevronDown',14)}</summary>
        <div class="workspace-more-links"><p class="nav-group-label">Work tools</p>${secondaryKeys.map(navButton).join('')}${accessKeys.length?`<p class="nav-group-label">People & access</p>${accessKeys.map(navButton).join('')}`:''}</div>
      </details>
    </nav>` : ''}
    <nav class="project-nav" aria-label="Projects">
      <p class="nav-label">PROJECTS</p>
      ${projectsForSidebar().map(item => `<button class="project-link ${project?.id === item.id ? 'active' : ''}" data-project="${item.id}" title="${escape(item.name)}">${icon('folder', 16)} <span>${escape(item.name)}</span>${project?.id === item.id ? '<i></i>' : ''}</button>`).join('')}
    </nav>
    <div class="sidebar-bottom">
      <span class="profile-icon">${icon(isMediator ? 'user' : 'shield', 18)}</span>
      <div><strong>${isMediator ? 'Mediator' : 'Developer'}</strong><small>${isMediator ? 'Project collaborator' : 'Workspace admin'}</small></div>
    </div>
  </aside>`;
}

function projectsForSidebar() {
  return isMediator ? [project] : projects;
}

function topbar() {
  return `<header class="topbar">
    <div class="breadcrumbs">
      <button class="nav-toggle icon-button" data-action="open-nav" aria-label="Open navigation" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button>
      <span class="breadcrumb-root">Workspace</span>
      <span class="breadcrumb-chevron">${icon('chevronRight', 14)}</span>
      <strong>${navigation.find(([key]) => key === section)[2]}</strong>
    </div>
    <div class="topbar-actions">${project ? '<button type="button" class="workspace-activity" data-action="workspace-people" aria-label="Workspace activity" title="Workspace activity"><span class="activity-dot"></span>' + icon('laptop', 17) + '<span class="activity-live">Checking activity…</span><span class="activity-signed"></span></button>' : ''}${themeSwitch()}<button class="button secondary top-action" data-action="sign-out" aria-label="Sign out">${icon('logout', 16)} <span class="sign-out-label">Sign out</span></button></div>
  </header>`;
}

function hero() {
  return `<section class="hero">
    <div class="hero-content">
      <p class="hero-id"><i></i> PROJECT ${escape(project.code)}</p>
      <h1>${escape(project.name)}</h1>
      <p class="hero-description">Manage client details and track progress with your mediator.</p>
    </div>
  </section>`;
}

function firstStatusColumn() {
  return project.columns.find(column => column.type === 'status');
}

function countRecords() {
  return project.rows.filter(row => Object.values(row.values).some(Boolean)).length;
}

function stats() {
  const statusColumn = firstStatusColumn();
  const cards = [
    ['Total clients', countRecords(), 'users', 'blue'],
    ...statusColumn ? [
      ['In progress', countWithStatus(statusColumn, 'In progress'), 'clock', 'aqua'],
      ['Awaiting review', countWithStatus(statusColumn, 'Awaiting review'), 'review', 'amber'],
      ['Completed', countWithStatus(statusColumn, 'Completed'), 'circleCheck', 'green'],
    ] : [],
  ];
  return `<section class="stats" aria-label="Client summary">${cards.map(([label, count, symbol, color]) => `<div class="stat-card">
    <span class="stat-icon ${color}">${icon(symbol, 21)}</span>
    <div><p>${label}</p><strong>${count}</strong></div>
  </div>`).join('')}</section>`;
}

function countWithStatus(column, status) {
  return project.rows.filter(row => row.values[column.id] === status).length;
}

function table() {
  const count = project.rows.length;
  return `<section class="table-card" aria-labelledby="records-title">
    <div class="table-heading">
      <div><h2 id="records-title">Client records</h2><p>${count} ${count === 1 ? 'row' : 'rows'} <span>·</span> ${project.columns.length} ${project.columns.length === 1 ? 'column' : 'columns'}</p></div>
      ${isMediator ? '' : `<div class="table-actions">
        <button class="button primary" data-action="add">${icon('plus', 18)} Add client</button>
        <details class="table-tools">
          <summary class="button secondary" aria-label="More table actions">${icon('more',18)} More ${icon('chevronDown',13)}</summary>
          <div class="table-tools-menu" aria-label="Table actions">
            <a href="/developer?workspace=${encodeURIComponent(project.id)}&view=import">${icon('table',17)} Upload CSV / PDF</a>
            <button type="button" data-action="layout">${icon('sliders',17)} Edit table</button>
            <button type="button" data-action="control">${icon('shield',17)} Control</button>
            <button type="button" data-action="share">${icon('link',17)} Share project</button>
          </div>
        </details>
      </div>`}
    </div>
    <p id="workspace-readonly" class="workspace-readonly" role="status" ${canEditRows() ? 'hidden' : ''}>${icon('lock', 15)} View only. The developer must allow editing before you can change client records or statuses.</p>
    <div class="table-toolbar">
      <label class="search">${icon('search', 18)}<input id="search" type="search" placeholder="Search clients…" aria-label="Search clients" value="${escape(query)}"></label>
      ${firstStatusColumn() ? `<label class="status-filter">${icon('filter', 16)}<select id="status-filter" aria-label="Filter by status"><option value="">All statuses</option>${statuses.map(status => `<option ${statusFilter === status ? 'selected' : ''}>${status}</option>`).join('')}</select>${icon('chevronDown', 13)}</label>` : ''}
      <button id="bulk-delete" class="button danger-text" data-action="bulk-delete" hidden>${icon('trash', 16)} <span></span></button>
    </div>
    <div id="table-body"></div>
  </section>`;
}

function matchedRows() {
  const normalizedQuery = query.trim().toLowerCase();
  const statusColumn = firstStatusColumn();
  return project.rows.filter(row => (
    (!statusFilter || !statusColumn || row.values[statusColumn.id] === statusFilter)
    && (!normalizedQuery || Object.values(row.values).some(value => value.toLowerCase().includes(normalizedQuery)))
  ));
}

function renderRows() {
  const target = document.querySelector('#table-body');
  if (!target) return;
  const matches = matchedRows();
  const totalPages = Math.max(1, Math.ceil(matches.length / perPage));
  page = Math.min(page, totalPages);
  const start = (page - 1) * perPage;
  const visible = matches.slice(start, start + perPage);
  const checked = visible.length && visible.every(row => selected.has(row.id));
  const columnCount = project.columns.length + (isMediator ? 1 : 2);
  const template = visible.map(row => `<tr>
    ${isMediator ? '' : `<td class="selection"><input type="checkbox" aria-label="Select ${escape(row.values[project.columns[0].id] || 'record')}" data-row-check="${row.id}" ${selected.has(row.id) ? 'checked' : ''}></td>`}
    ${project.columns.map((column, index) => rowCell(row, column, index)).join('')}
    <td class="row-actions"><button class="icon-button row-edit" ${canEditRow(row.id) ? '' : 'disabled'} data-row-edit="${row.id}" aria-label="Edit ${escape(row.values[project.columns[0].id] || 'record')}" title="Edit record">${icon('pencil', 16)}</button></td>
  </tr>`).join('');
  const empty = project.rows.length
    ? '<strong>No matching records</strong><p>Try a different search or status.</p>'
    : `<strong>No client records yet</strong>${isMediator ? '' : '<p>Add a client or set up your table to get started.</p>'}`;
  target.innerHTML = `<div class="table-scroll" tabindex="0" role="region" aria-label="Scrollable client records"><table>
    <thead><tr>
      ${isMediator ? '' : `<th class="selection" scope="col"><input type="checkbox" id="select-all" aria-label="Select all records on this page" ${checked ? 'checked' : ''} ${visible.length ? '' : 'disabled'}></th>`}
      ${project.columns.map((column, index) => `<th scope="col" ${index === 0 && column.type === 'text' ? 'class="name-column"' : ''}>${escape(column.name)}</th>`).join('')}
      <th scope="col" class="row-actions"><span class="visually-hidden">Actions</span></th>
    </tr></thead>
    <tbody>${template || `<tr><td colspan="${columnCount}" class="empty-table"><span class="empty-icon">${icon('table', 22)}</span>${empty}</td></tr>`}</tbody>
    </table></div>
    <div class="table-footer">
      <span>${matches.length ? `Showing ${start + 1}–${start + visible.length} of ${matches.length} records` : '0 records'}</span>
      <div class="pagination" aria-label="Pagination">
        <button class="icon-button" data-action="prev" aria-label="Previous page" ${page === 1 ? 'disabled' : ''}>${icon('chevronLeft', 15)}</button>
        <span aria-live="polite">Page ${page} of ${totalPages}</span>
        <button class="icon-button" data-action="next" aria-label="Next page" ${page === totalPages ? 'disabled' : ''}>${icon('chevronRight', 15)}</button>
      </div>
    </div>`;
  if (!isMediator) updateSelection(visible);
}

function updateSelection(visible = matchedRows().slice((page - 1) * perPage, page * perPage)) {
  const checkbox = document.querySelector('#select-all');
  checkbox.checked = visible.length > 0 && visible.every(row => selected.has(row.id));
  checkbox.indeterminate = visible.some(row => selected.has(row.id)) && !checkbox.checked;
  const bulkDelete = document.querySelector('#bulk-delete');
  bulkDelete.hidden = selected.size === 0;
  bulkDelete.querySelector('span').textContent = `Delete selected (${selected.size})`;
}

function rowCell(row, column, index) {
  const value = row.values[column.id];
  if (!value && column.type !== 'status') return '<td class="missing-value">—</td>';
  if (column.type === 'status') {
    const name = row.values[project.columns[0].id] || 'client record';
    return `<td><select class="inline-status" ${canEditCell(row.id, column.id) && !statusSavePending ? '' : 'disabled'} aria-label="${escape(column.name)} for ${escape(name)}" data-status-row="${row.id}" data-status-column="${column.id}"><option value="" ${!value ? 'selected' : ''}>Select status</option>${statuses.map(status => `<option value="${status}" ${status === value ? 'selected' : ''}>${status}</option>`).join('')}</select></td>`;
  }
  if (column.type === 'date') {
    const date = new Date(value + 'T12:00:00');
    const formatted = Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
    return `<td class="date-cell" title="${escape(value)}">${escape(formatted)}</td>`;
  }
  if (index === 0 && column.type === 'text') {
    const initials = value.split(/\s+/).slice(0, 2).map(word => [...word][0]).join('').toUpperCase();
    const hue = [...value].reduce((sum, letter) => sum + letter.codePointAt(0), 0) % 5;
    return `<td class="name-cell" title="${escape(value)}"><div><span aria-hidden="true" class="avatar avatar-${hue}">${escape(initials)}</span><span><strong>${escape(value)}</strong>${row.source ? `<small class="record-source" title="${escape(row.source.filename)}">${escape(row.source.filename)} · ${row.source.page ? `p. ${row.source.page} · ` : ''}row ${row.source.row}</small>` : ''}</span></div></td>`;
  }
  return `<td title="${escape(value)}">${escape(value)}</td>`;
}

function mediatorUrl() {
  const url = new URL('/mediator', location.origin);
  url.searchParams.set('project', project.code);
  return url.href;
}

function accessPage() {
  return `<div class="page-heading"><h1>Project access</h1><p>Invite a mediator to ${escape(project.name)}.</p></div>
    <section class="access-card">
      <div class="access-heading"><span class="stat-icon aqua">${icon('lock', 22)}</span><div><h2>Mediator credentials</h2><p>Share the project link and password with your mediator.</p></div></div>
      <label class="field">Project ID</label><div class="copy-field"><code>${escape(project.code)}</code><button class="button secondary" data-action="copy-id">${icon('copy', 16)} Copy ID</button></div>
      <label class="field">Mediator sign-in link</label><div class="copy-field"><span>${escape(mediatorUrl())}</span><button class="button secondary" data-action="copy-link">${icon('copy', 16)} Copy link</button></div>
      <div class="access-password"><div><strong>Password</strong><p>${project.hasPassword ? 'A password is set for this project.' : 'Set a password before sharing access.'}</p></div><button class="button secondary" data-action="password">${icon('lock', 16)} ${project.hasPassword ? 'Change password' : 'Set password'}</button></div>
    </section><div id="access-workflows"></div>`;
}

function renderWorkspace() {
  const content = !project ? `<div class="page-heading"><h1>Projects</h1></div>
    <section class="access-card empty-workspace">
      <span class="stat-icon aqua">${icon('folder', 22)}</span>
      <h2>Create your first project</h2>
      <p>Set up a private client table and choose who can access it.</p>
      <button class="button primary" data-action="create">${icon('plus', 18)} New project</button>
    </section>`
    : ['work','reviews','pipeline','today','history','import'].includes(section) ? workflows.page(section)
    : section === 'control' && !isMediator ? controlPage()
    : section === 'access' ? accessPage()
    : section === 'overview' ? hero() + stats() + table()
      : `<div class="page-heading"><h1>${escape(project.name)}</h1><p>Project ${escape(project.code)}${isMediator ? ' · Mediator workspace' : ''}</p></div>${table()}`;
  app.innerHTML = `<div class="shell">${sidebar()}<button class="nav-scrim" data-action="close-nav" aria-label="Close navigation" hidden></button>
    <div class="main-area">${topbar()}<main class="content" id="main-content">${content}</main></div>
  </div>`;
  renderRows();
  if (['work','reviews','pipeline','today','history','import'].includes(section)) workflows.mount(section);
  if (section==='access' && project) workflows.access(document.querySelector('#access-workflows'));
  ensureWorkspacePresence();
  if (section === 'control' && !isMediator && project) loadControl(project.id);
}

function canEditRows() { return Boolean(project && (!isMediator || project.canEdit === true)); }
function canEditRow(rowId) { return canEditRows() && (!isMediator || project.editableRowIds === null || !Array.isArray(project.editableRowIds) || project.editableRowIds.includes(rowId)); }
function canEditCell(rowId, columnId) { return canEditRow(rowId) && (!isMediator || !Array.isArray(project.editableColumnIds) || project.editableColumnIds.includes(columnId)); }

function paintEditingPermission() {
  const allowed = canEditRows();
  const banner = document.querySelector('#workspace-readonly');
  if (banner) {
    const limited = isMediator && allowed && (Array.isArray(project.editableColumnIds) && project.editableColumnIds.length < project.columns.length || Array.isArray(project.editableRowIds));
    banner.hidden = allowed && !limited;
    banner.innerHTML = icon('lock', 15) + (allowed ? 'Editing is limited to the rows and columns assigned by the developer.' : 'View only. The developer must allow editing before you can change client records or statuses.');
  }
  document.querySelectorAll('.row-edit').forEach(control => { control.disabled = !canEditRow(control.dataset.rowEdit); });
  document.querySelectorAll('.inline-status').forEach(control => { control.disabled = !canEditCell(control.dataset.statusRow, control.dataset.statusColumn) || statusSavePending; });
  if (dialog.open && dialog.dataset.kind === 'client-record') {
    const submitButton = dialog.querySelector('[type="submit"]');
    const rowAllowed = canEditRow(dialog.dataset.rowId);
    if (submitButton) submitButton.disabled = !rowAllowed || submitButton.getAttribute('aria-busy') === 'true';
    dialog.querySelectorAll('[data-edit-column]').forEach(control => { control.disabled = !canEditCell(dialog.dataset.rowId, control.dataset.editColumn); });
    const message = dialog.querySelector('.dialog-status');
    if (message) { message.hidden = rowAllowed;message.textContent = 'Editing permission was removed. Your changes have not been saved.'; }
  }
}

function paintWorkspaceActivity() {
  const button = document.querySelector('.workspace-activity');
  if (!button) return;
  const data = presenceTracker?.snapshot;
  const stale = !data || Date.now() - presenceTracker.checkedAt > 75_000;
  button.classList.toggle('is-live', !stale && data.live > 0);
  button.querySelector('.activity-live').textContent = stale ? (presenceTracker?.failed ? 'Activity unavailable' : 'Checking activity…') : `${data.live} live`;
  button.querySelector('.activity-signed').textContent = stale ? '' : `${data.signedIn} signed in`;
  button.setAttribute('aria-label', stale ? 'Workspace activity unavailable' : `Workspace activity: ${data.live} live, ${data.signedIn} signed in`);
}

function sendWorkspaceAway(tracker) {
  const body = JSON.stringify({ tabId: tracker.tabId, sequence: ++tracker.sequence, active: false });
  navigator.sendBeacon('/api/workspaces/' + tracker.id + '/presence', new Blob([body], { type: 'application/json' }));
}

function stopWorkspacePresence() {
  if (!presenceTracker) return;
  clearInterval(presenceTracker.timer);
  sendWorkspaceAway(presenceTracker);
  presenceTracker = null;
}

async function pollWorkspaceActivity(tracker) {
  if (tracker !== presenceTracker || tracker.busy || document.hidden) return;
  tracker.busy = true;
  try {
    const data = await api('workspaces/' + tracker.id + '/presence', 'POST', { tabId: tracker.tabId, sequence: ++tracker.sequence, active: Date.now() - lastWorkspaceInput < 120_000 });
    if (tracker !== presenceTracker || project?.id !== tracker.id) return;
    tracker.snapshot = data;tracker.checkedAt = Date.now();tracker.failed = false;
    if (isMediator && project.viewFingerprint !== data.viewFingerprint) { const id=project.id;const refreshed=await api('account/projects/'+id);if(project?.id!==id)return;if(dialog.open)dialog.close();updateProject(refreshed.project);renderWorkspace(); }
    project.canEdit = data.canEdit;project.editableColumnIds = data.editableColumnIds;project.editableRowIds = data.editableRowIds;project.reviewColumnIds=data.reviewColumnIds;project.canManagePipeline=data.canManagePipeline;
    paintEditingPermission();paintWorkspaceActivity();
    if (dialog.open && dialog.dataset.kind === 'workspace-people' && !document.querySelector('[data-edit-saving]')) await loadWorkspacePeople(tracker.id);
  } catch (error) {
    if (tracker !== presenceTracker) return;
    tracker.failed = true;tracker.snapshot = null;paintWorkspaceActivity();
    if (error.status === 404) {
      stopWorkspacePresence();project = null;projects = [];sharePasswords.clear();
      if (dialog.open) dialog.close();
      app.innerHTML = `<main class="error-page">${brand()}<h1>Workspace access changed</h1><p>This workspace is no longer available to your account.</p><a class="button primary" href="/workspaces">All workspaces</a></main>`;
    }
  } finally { tracker.busy = false; }
}

function ensureWorkspacePresence() {
  if (!project || !(isMediator || isDeveloper)) return;
  if (presenceTracker?.id !== project.id) {
    stopWorkspacePresence();
    const tracker = { id: project.id, tabId: crypto.randomUUID(), sequence: 0, busy: false, snapshot: null, checkedAt: 0 };
    presenceTracker = tracker;lastWorkspaceInput = Date.now();
    tracker.timer = setInterval(() => { paintWorkspaceActivity();pollWorkspaceActivity(tracker); }, 30_000);
    pollWorkspaceActivity(tracker);
  }
  paintWorkspaceActivity();paintEditingPermission();
}

for (const event of ['pointerdown', 'keydown', 'input', 'scroll']) document.addEventListener(event, () => { lastWorkspaceInput = Date.now(); }, { passive: true, capture: true });
document.addEventListener('visibilitychange', () => {
  if (!presenceTracker) return;
  if (document.hidden) { sendWorkspaceAway(presenceTracker);return; }
  lastWorkspaceInput = Date.now();pollWorkspaceActivity(presenceTracker);
});
window.addEventListener('online', () => { if (presenceTracker) pollWorkspaceActivity(presenceTracker); });
window.addEventListener('offline', () => { if (presenceTracker) { presenceTracker.snapshot = null;presenceTracker.failed = true;paintWorkspaceActivity(); } });

async function openWorkspacePeople() {
  if (!project) return;
  const id = project.id;
  const explanation = 'Signed in counts people with a current Google session who opened this workspace. Live means their tab is visible with activity in the last 2 minutes. Counts refresh about every 30 seconds; disconnected tabs expire within 75 seconds.';
  if (isMediator) {
    const data = presenceTracker?.snapshot;
    openDialog('Workspace activity', explanation, `<div class="people-summary"><span><strong>${data ? data.live : '—'}</strong> live</span><span><strong>${data ? data.signedIn : '—'}</strong> signed in</span></div><p class="field-hint">Your access: <strong>${canEditRows() ? 'Can edit client records' : 'View only'}</strong>. The developer controls editing permissions.</p>`, '', null);
    return;
  }
  openDialog('Workspace activity & access', explanation, '<div id="workspace-people-content" aria-live="polite">Loading workspace members…</div>', '', null, { kind: 'workspace-people' });
  dialog.dataset.workspaceId = id;
  await loadWorkspacePeople(id);
}

async function loadWorkspacePeople(id) {
  try {
    const data = await api('workspaces/' + id + '/people');
    if (!dialog.open || dialog.dataset.kind !== 'workspace-people' || dialog.dataset.workspaceId !== id) return;
    document.querySelector('#workspace-people-content').innerHTML = `<div class="people-summary"><span><strong>${data.live}</strong> live</span><span><strong>${data.signedIn}</strong> signed in</span><span><strong>${data.people.length}</strong> members</span></div>
      <h3 class="people-heading">Mediator editing controls</h3><p class="field-hint">Every mediator starts with view-only access. Allow editing only for people you trust. Removing permission blocks new edits immediately.</p>
      <ul class="workspace-people-list">${data.people.map(person => `<li><div class="person-info"><strong>${escape(person.name)}</strong>${person.email && person.name !== person.email ? `<small>${escape(person.email)}</small>` : ''}<span class="person-state ${person.live ? 'live' : ''}">${person.live ? '<i></i> Live' : person.signedIn ? 'Signed in · idle or away' : 'Signed out'} · ${person.role === 'developer' ? 'Developer' : 'Mediator'}</span></div>${person.role === 'developer' ? '<span class="person-owner">Workspace owner</span>' : `<div class="person-control-actions"><a class="button secondary" href="/developer?workspace=${encodeURIComponent(id)}&view=control&member=${encodeURIComponent(person.id)}">${icon('sliders', 14)} Control</a><button type="button" class="permission-switch" role="switch" aria-checked="${person.canEdit}" aria-label="Allow editing for ${escape(person.name)}" data-action="mediator-edit-access" data-member-id="${person.id}" data-allowed="${person.canEdit}"><span class="switch-track"><i></i></span><span>${person.canEdit ? 'Can edit' : 'View only'}</span></button></div>`}</li>`).join('')}</ul>${data.people.some(person => person.role === 'mediator') ? '' : '<p class="field-hint">No mediators have joined yet. Share the project ID and password, then allow editing here after they join.</p>'}
      <h3 class="people-heading">Recent changes</h3><p class="field-hint">Latest 50 entries, with up to 200 retained per workspace. History starts when this feature is enabled.</p>
      ${data.changes.length ? `<ol class="workspace-history">${data.changes.map(change => `<li><strong title="${escape(change.actorEmail)}">${escape(change.actor)}</strong> ${change.kind === 'record_updated' ? `updated ${escape(change.label)}` : `${change.kind === 'edit_scope_changed' ? 'changed Control for' : change.kind === 'edit_access_granted' ? 'allowed editing for' : 'removed editing for'} ${escape(change.label)}`}${change.actorEmail && change.actorEmail !== change.actor ? `<small class="change-author-email">${escape(change.actorEmail)}</small>` : ''}<time datetime="${new Date(change.createdAt).toISOString()}">${escape(new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(change.createdAt))}</time>${change.details.length ? `<details><summary>${change.details.length} field ${change.details.length === 1 ? 'change' : 'changes'}</summary>${change.details.map(field => `<div class="field-change"><strong>${escape(field.field)}</strong><span><del>${escape(field.before || 'Empty')}</del> → <ins>${escape(field.after || 'Empty')}</ins></span></div>`).join('')}</details>` : ''}</li>`).join('')}</ol>` : '<p class="history-empty">No recorded changes yet. Future client edits and permission changes will appear here.</p>'}`;
  } catch (error) {
    if (dialog.open && dialog.dataset.kind === 'workspace-people') document.querySelector('#workspace-people-content').textContent = error.message;
  }
}

async function toggleMediatorEditing(button) {
  const id = dialog.dataset.workspaceId;
  button.disabled = true;button.dataset.editSaving = 'true';
  try {
    await api('workspaces/' + id + '/permissions/' + button.dataset.memberId, 'PATCH', { canEdit: button.dataset.allowed !== 'true' });
    const memberId = button.dataset.memberId;
    await loadWorkspacePeople(id);
    dialog.querySelector(`[data-member-id="${memberId}"]`)?.focus();
    notify('Mediator editing permission updated.');
  } catch (error) { notify(error.message);button.disabled = false;delete button.dataset.editSaving; }
}

function navigateWorkspaceSection(next) {
  section = next;
  if ((isDeveloper || isMediator) && project) history.replaceState(null, '', (isMediator?'/mediator':'/developer')+'?workspace=' + encodeURIComponent(project.id) + '&view=' + encodeURIComponent(next));
  renderWorkspace();
}

function controlPage() {
  return `<section class="control-page"><div class="control-page-heading"><div><p class="eyebrow">WORKSPACE PERMISSIONS</p><h1>Control</h1><p>Choose the columns and rows each mediator can change in ${escape(project.name)}. Choose viewing, editing, and approval permissions separately. Hidden fields and rows are never sent to the mediator.</p></div><div class="control-page-tools"><button class="button secondary" data-action="workspace-people">${icon('users', 16)} Activity & people</button><button class="button secondary" data-action="refresh-control">${icon('clock', 16)} Refresh</button></div></div><div id="control-content" aria-live="polite"><p class="control-loading">Loading mediator controls…</p></div></section>`;
}

async function loadControl(projectId) {
  const request = {};
  controlState = { request, projectId, drafts: new Map(), busy: false };
  try {
    const data = await api('workspaces/' + projectId + '/control');
    if (controlState?.request !== request || project?.id !== projectId || section !== 'control') return;
    controlState.data = data;
    if (!data.people.length) {
      document.querySelector('#control-content').innerHTML = `<div class="control-empty">${icon('users', 28)}<h2>No mediators yet</h2><p>Share this workspace’s project ID and password. When a mediator joins, choose their editable rows and columns here.</p><button class="button primary" data-action="share">${icon('link', 16)} Share project</button></div>`;
      return;
    }
    const requested = new URLSearchParams(location.search).get('member');
    renderControlMember(data.people.some(person => person.id === requested) ? requested : data.people[0].id);
  } catch (error) {
    if (controlState?.request === request && document.querySelector('#control-content')) document.querySelector('#control-content').textContent = error.message;
  }
}

function renderControlMember(memberId) {
  const state = controlState;
  if (!state?.data || state.busy) return;
  const person = state.data.people.find(person => person.id === memberId);
  if (!person) return;
  state.memberId = memberId;
  let draft = state.drafts.get(memberId);
  if (!draft) { draft = { ...person, columnIds: new Set(person.columnIds), rowIds: new Set(person.rowIds), dirty: false };state.drafts.set(memberId, draft); }
  const { data } = state;
  const region = document.querySelector('#control-content');
  region.innerHTML = `<div class="control-layout"><aside class="control-members" aria-label="Choose mediator"><h2>Mediators <span>${data.people.length}</span></h2>${data.people.map(member => `<button type="button" class="control-member ${member.id === memberId ? 'selected' : ''}" data-control-member="${member.id}" aria-pressed="${member.id === memberId}"><strong>${escape(member.name)}</strong><small>${escape(member.email)}</small><span>${member.enabled ? 'Editing enabled' : 'View only'}${state.drafts.get(member.id)?.dirty ? ' · Unsaved' : ''}</span></button>`).join('')}</aside>
    <form id="control-form" class="control-editor"><div class="control-editor-heading"><div><h2>${escape(person.name)}</h2><p>${escape(person.email)}</p></div><span class="control-state" id="control-state">${draft.dirty ? 'Unsaved changes' : 'Saved permissions'}</span></div>
      <label class="control-enable"><input type="checkbox" name="enabled" ${draft.enabled ? 'checked' : ''}><span><strong>Allow this mediator to edit</strong><small>Turn off to make every record view-only without clearing your selections.</small></span></label>
      <fieldset class="control-fieldset"><legend>Editable columns</legend><p>Select the fields this mediator can update. New columns stay locked until you select them.</p><div class="control-selection-tools"><span id="control-column-count"></span><button type="button" data-control-select="columns-all">Select all</button><button type="button" data-control-select="columns-none">Clear</button></div><div class="control-columns">${data.columns.map(column => `<label class="control-check"><input type="checkbox" name="columnIds" value="${column.id}" ${draft.columnIds.has(column.id) ? 'checked' : ''}><span><strong>${escape(column.name)}</strong><small>${escape(types[column.type] || column.type)}</small></span></label>`).join('')}</div></fieldset>
      <fieldset class="control-fieldset"><legend>Editable rows</legend><p>Restrict this mediator to specific clients, or allow every row.</p><div class="control-row-modes"><label><input type="radio" name="rowMode" value="all" ${draft.rowMode === 'all' ? 'checked' : ''}> All rows, including new rows</label><label><input type="radio" name="rowMode" value="selected" ${draft.rowMode === 'selected' ? 'checked' : ''}> Only selected rows</label></div><div id="control-row-picker" ${draft.rowMode === 'all' ? 'hidden' : ''}><label class="search control-row-search">${icon('search', 16)}<input type="search" id="control-row-search" placeholder="Find a client or row number" aria-label="Find rows to assign"></label><div class="control-selection-tools"><span id="control-row-count"></span><button type="button" data-control-select="rows-all">Select all rows</button><button type="button" data-control-select="rows-none">Clear</button></div><div class="control-rows" tabindex="0" role="group" aria-label="Rows available for editing">${data.rows.map(row => `<label class="control-check" data-control-row-label><input type="checkbox" name="rowIds" value="${row.id}" ${draft.rowIds.has(row.id) ? 'checked' : ''}><span><small>ROW ${row.index}</small><strong>${escape(row.label)}</strong></span></label>`).join('') || '<p class="field-hint">No client rows yet. Add clients before assigning specific rows.</p>'}</div><p id="control-row-no-match" class="field-hint" hidden>No matching rows.</p></div></fieldset>
      <div class="control-save"><div><p id="control-summary"></p><p id="control-feedback" role="status" hidden></p></div><button class="button primary" type="submit">${icon('shield', 16)} Save control</button></div>
    </form></div>`;
  region.querySelectorAll('[data-control-member]').forEach(button => button.addEventListener('click', () => renderControlMember(button.dataset.controlMember)));
  const form = document.querySelector('#control-form');
  workflows.control(form, draft, data);
  form.addEventListener('change', () => {
    draft.enabled = form.elements.enabled.checked;
    draft.columnIds = new Set([...form.querySelectorAll('[name="columnIds"]:checked')].map(input => input.value));
    draft.rowIds = new Set([...form.querySelectorAll('[name="rowIds"]:checked')].map(input => input.value));
    Object.assign(draft,workflows.controlValues(form));
    draft.rowMode = form.elements.rowMode.value;draft.dirty = true;paintControlSummary();
  });
  form.querySelectorAll('[data-control-select]').forEach(button => button.addEventListener('click', () => {
    const [kind, select] = button.dataset.controlSelect.split('-');
    form.querySelectorAll(`[name="${kind === 'columns' ? 'columnIds' : 'rowIds'}"]`).forEach(input => { input.checked = select === 'all'; });
    form.dispatchEvent(new Event('change'));
  }));
  document.querySelector('#control-row-search').addEventListener('input', event => {
    const query = event.target.value.trim().toLowerCase();let visible = 0;
    form.querySelectorAll('[data-control-row-label]').forEach(label => { label.hidden = !label.textContent.toLowerCase().includes(query);if (!label.hidden) visible++; });
    document.querySelector('#control-row-no-match').hidden = visible > 0;
  });
  form.addEventListener('submit', event => { event.preventDefault();saveControl(form, state, draft); });
  paintControlSummary();
}

function paintControlSummary() {
  const state = controlState;const draft = state?.drafts.get(state.memberId);
  if (!draft || !document.querySelector('#control-form')) return;
  document.querySelector('#control-column-count').textContent = `${draft.columnIds.size} of ${state.data.columns.length} columns selected`;
  document.querySelector('#control-row-count').textContent = `${draft.rowIds.size} of ${state.data.rows.length} rows selected`;
  document.querySelector('#control-row-picker').hidden = draft.rowMode === 'all';
  document.querySelector('#control-state').textContent = draft.dirty ? 'Unsaved changes' : 'Saved permissions';
  document.querySelector('#control-summary').textContent = draft.enabled ? `${draft.columnIds.size} editable columns · ${draft.rowMode === 'all' ? 'all rows' : draft.rowIds.size + (draft.rowIds.size === 1 ? ' selected row' : ' selected rows')} · also limited by visible data` : 'View only · no client edits allowed';
}

async function saveControl(form, state, draft) {
  if (state.busy) return;
  const feedback = form.querySelector('#control-feedback');feedback.hidden = true;
  if (draft.enabled && (!draft.columnIds.size || draft.rowMode === 'selected' && !draft.rowIds.size)) { feedback.textContent = 'Select at least one column and one row before allowing editing.';feedback.hidden = false;return; }
  state.busy = true;
  const extra = workflows.controlValues(form);
  const controls = [...document.querySelectorAll('#control-content button, #control-content input, #control-content select')];controls.forEach(input => { input.disabled = true; });
  try {
    const saved = await api('workspaces/' + state.projectId + '/control/' + draft.id, 'PUT', { ...extra, enabled: draft.enabled, columnIds: [...draft.columnIds], rowMode: draft.rowMode, rowIds: draft.rowMode === 'all' ? [] : [...draft.rowIds], expectedRevision: draft.revision, schemaVersion: state.data.schemaVersion, rowsVersion: state.data.rowsVersion });
    if (controlState !== state || section !== 'control') return;
    state.data.people = state.data.people.map(person => person.id === saved.id ? saved : person);
    state.drafts.delete(saved.id);state.busy = false;renderControlMember(saved.id);
    const message = document.querySelector('#control-feedback');message.textContent = 'Control saved. The mediator can edit only the assigned rows and columns.';message.hidden = false;
  } catch (error) {
    if (controlState === state && feedback.isConnected) { feedback.textContent = error.message;feedback.hidden = false; }
  } finally { state.busy = false;controls.forEach(input => { input.disabled = false; }); }
}

function inputPassword(label, autocomplete, minimum = 8) {
  return `<label class="field" for="password-field">${label}</label>
    <div class="password-wrap"><input class="input" id="password-field" name="password" type="password" autocomplete="${autocomplete}" required maxlength="128" ${autocomplete === 'new-password' ? `minlength="${minimum}"` : ''}>
    <button class="icon-button toggle-password" type="button" data-action="toggle-password" aria-label="Show password" aria-pressed="false">${icon('eye', 19)}</button></div>`;
}

function renderLanding() {
  app.innerHTML = `<main class="landing" id="main-content">
    <header class="landing-nav">
      <a class="brand-home" href="/" aria-label="WorkManaGVi home">${brand()}</a>
      <nav aria-label="Main navigation">
        ${themeSwitch()}
        <a class="nav-text" href="#how-it-works">How it works</a>
        <a class="button primary" href="/workspaces">Sign in ${icon('external', 16)}</a>
      </nav>
    </header>
    ${featureStrip()}
    <section class="landing-hero" aria-labelledby="entry-title">
      <div class="landing-copy">
        <p class="eyebrow">A CLEARER WAY TO WORK</p>
        <h1 id="entry-title">YOUR WORK.<br><span>IN FLOW.</span></h1>
        <p class="landing-description">Bring projects, client records, and follow-ups together. Give every handoff a clear direction.</p>
        <div class="landing-actions">
          <a href="/workspaces" class="button primary large-button">Get started ${icon('external', 18)}</a>
          <p class="entry-flow-note">Sign in with Google. Then choose Developer or Mediator.</p>
        </div>
        <p class="privacy-note">${icon('lock', 14)} Client details are available after sign-in.</p>
      </div>
      ${workflowShowcase()}
    </section>
    <section class="landing-features" id="how-it-works" aria-label="How WorkManaGVi works">
      <article><span class="feature-icon">${icon('table', 21)}</span><div><h2>STRUCTURE YOUR DATA</h2><p>Import leads, map your fields, and check records before adding them to your workspace.</p></div></article>
      <article><span class="feature-icon">${icon('lock', 21)}</span><div><h2>CONTROL PROJECT ACCESS</h2><p>Choose what each mediator can view, edit, or suggest for review.</p></div></article>
      <article><span class="feature-icon">${icon('circleCheck', 21)}</span><div><h2>TRACK THE NEXT STEP</h2><p>Assign follow-ups and keep each lead moving through a clear pipeline.</p></div></article>
    </section>
    <footer class="landing-footer"><span>WorkManaGVi. Your work, in flow.</span><button class="intro-replay" type="button" data-action="replay-intro">Watch introduction ${icon('external', 13)}</button><a href="/workspaces">Your workspace ${icon('external', 14)}</a></footer>
  </main>`;
  mountWorkflowShowcase(document.querySelector('.workflow-showcase'));
  mountFeatureStrip(document.querySelector('.feature-strip'));
}

function authStory() {
  return `<section class="auth-story" aria-labelledby="auth-story-title">
    <span class="eyebrow">A SHARED WAY FORWARD</span>
    <h2 id="auth-story-title">EVERY DETAIL.<br><span>A SHARED VIEW.</span></h2>
    <p>Your projects and client details, ready for the next person to move them forward.</p>
    <div class="auth-flow"><span>${icon('folder', 18)} Create a project</span><i></i><span>${icon('users', 18)} Share the details</span><i></i><span>${icon('circleCheck', 18)} Work together</span></div>
    <div class="auth-assurance">${icon('lock', 17)}<p>One Google account. Your developer and mediator workspaces.</p></div>
  </section>`;
}

function playLogoIntro(replay = false) {
  if (!window.HTMLDialogElement?.prototype.showModal || document.querySelector('.logo-intro[open]')) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced && !replay) return;
  try {
    if (!replay && sessionStorage.getItem('workmanagvi-intro-v1-seen')) return;
  } catch {}
  const intro = document.createElement('dialog');
  intro.className = 'logo-intro';
  intro.setAttribute('aria-label', 'WorkManaGVi introduction');
  intro.innerHTML = `
    <video preload="auto" muted playsinline poster="/workmanagvi-intro-poster.webp" aria-label="Light streams organize into the WorkManaGVi W symbol, followed by the name and Your work. In flow.">
      <source src="/workmanagvi-intro-portrait.mp4" type="video/mp4" media="(max-width: 600px)">
      <source src="/workmanagvi-intro.mp4" type="video/mp4">
    </video>
    <div class="intro-controls"><button class="button intro-sound" type="button" aria-pressed="false">Sound off</button><button class="button intro-skip" type="button" autofocus>Skip intro ${icon('chevronRight', 15)}</button></div>
    <span class="intro-counter" aria-hidden="true">01 / WORK, IN FLOW</span><span class="intro-progress" aria-hidden="true"><i></i></span>
  `;
  const video = intro.querySelector('video'),previousFocus=document.activeElement;
  let dismissed=false,watchdog;
  const dismiss = () => { if (intro.open && !intro.classList.contains('is-closing')) { intro.classList.add('is-closing');setTimeout(()=>{if(intro.open)intro.close();},220); } };
  // Network failures must never trap a visitor; the clock starts only when the video plays.
  const loadingTimeout=setTimeout(dismiss,12000);
  video.addEventListener('playing',()=>{
    clearTimeout(loadingTimeout);
    try { sessionStorage.setItem('workmanagvi-intro-v1-seen','1'); } catch {}
    intro.classList.add('is-playing');
    watchdog=setTimeout(dismiss, Math.max(10000,((video.duration||7.4)+3)*1000));
  },{once:true});
  video.addEventListener('timeupdate',()=>intro.querySelector('.intro-progress i').style.transform=`scaleX(${video.currentTime/(video.duration||7.4)})`);
  intro.addEventListener('close',()=>{
    if(dismissed)return;dismissed=true;clearTimeout(loadingTimeout);clearTimeout(watchdog);video.pause();intro.remove();
    try {sessionStorage.setItem('workmanagvi-intro-v1-seen','1');}catch{}
    if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
  },{once:true});
  intro.querySelector('.intro-skip').addEventListener('click',dismiss);
  intro.querySelector('.intro-sound').addEventListener('click',event=>{video.muted=!video.muted;event.currentTarget.textContent=video.muted?'Sound off':'Sound on';event.currentTarget.setAttribute('aria-pressed',String(!video.muted));});
  video.addEventListener('ended',dismiss,{once:true});video.addEventListener('error',dismiss,{once:true});
  document.body.append(intro);intro.showModal();video.play().catch(dismiss);
}

async function loadDeveloperWorkspace() {
  ({ projects } = await api('developer/workspace'));
  const requested = new URLSearchParams(location.search).get('workspace');
  project = projects.find(item => item.id === requested) || projects.find(item => item.id === localStorage.getItem('relay-project')) || projects[0] || null;
  if (requested && project?.id !== requested) throw new Error('This workspace is no longer available to your account.');
}

function renderDeveloperSignIn(register = false, message = '') { renderAccountLogin(false, message); }
function renderSignIn(message = '') { renderAccountLogin(false, message); }

async function loadIdentityOptions() {
  try {
    const config = await api('account/config');
    if (config.enabled) {
      await prepareIdentity(config.firebase);
      identityEnabled = true;
      phoneIdentityEnabled = config.providers?.phone === true;
    }
  } catch { identityEnabled = false; }
}

function googleMark() {
  return `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6C44.4 38.03 46.98 31.92 46.98 24.55Z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.8 23.8 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>`;
}

function identityButtons(link = false, divider = 'or use your WorkManaGVi account', identities = []) {
  if (!identityEnabled) return '';
  const hasGoogle = link && identities.some(item => item.provider === 'google.com');
  const hasPhone = link && identities.some(item => item.provider === 'phone');
  const google = hasGoogle ? '' : `<button class="button secondary identity-google" type="button" data-action="identity-google" data-mode="${link ? 'link' : 'login'}">${googleMark()} ${link ? 'Connect Google' : 'Continue with Google'}</button>`;
  const phone = phoneIdentityEnabled && !hasPhone ? `<button class="button secondary" type="button" data-action="identity-phone" data-mode="${link ? 'link' : 'login'}">${icon('phone', 17)} ${link ? 'Connect phone' : 'Continue with phone'}</button>` : '';
  if (!google && !phone) return '';
  return `<div class="identity-options" aria-label="${link ? 'Connect a sign-in method' : 'Sign-in options'}">${google}${phone}</div>${link ? '' : '<div class="auth-divider"><span>' + escape(divider) + '</span></div>'}`;
}

function connectedMethods(identities) {
  if (!identities.length) return '';
  return `<div class="linked-methods" aria-label="Connected sign-in methods">${identities.map(item => {
    const phone = item.provider === 'phone';
    const label = phone ? 'Phone' : 'Google';
    const address = phone ? item.phone : item.email;
    return `<div class="linked-method" data-connected-provider="${escape(item.provider)}"><div class="linked-method-heading"><span class="linked-method-provider">${phone ? icon('phone', 18) : googleMark()} ${label}</span><span class="connection-badge">${icon('circleCheck', 14)} Connected</span></div><p class="linked-method-address">${escape(address || label + ' account')}</p></div>`;
  }).join('')}</div>`;
}

function identityFeedback(message, state = 'success') {
  const feedback = document.querySelector('#identity-feedback');
  if (!feedback) return notify(message);
  feedback.hidden = false;
  feedback.textContent = message;
  feedback.dataset.state = state;
  feedback.setAttribute('role', state === 'error' ? 'alert' : 'status');
}

async function finishIdentityConnection(provider) {
  const account = await renderAccountWorkspaces();
  const label = provider === 'phone' ? 'Phone' : 'Google';
  if (account.identities.some(item => item.provider === provider)) {
    identityFeedback(`${label} connected successfully. You can use it to sign in to this WorkManaGVi account.`);
  } else {
    identityFeedback(`${label} sign-in completed, but the connection could not be confirmed. Please try connecting again.`, 'error');
  }
  document.querySelector('#identity-feedback')?.scrollIntoView({ block: 'nearest' });
}

async function googleLogin(button) {
  const link = button.dataset.mode === 'link';
  const previous = button.innerHTML;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.innerHTML = `${googleMark()} ${link ? 'Connecting Google…' : 'Signing in…'}`;
  if (link) identityFeedback('Complete the Google sign-in window to connect your account.', 'pending');
  try {
    const idToken = await googleSignIn();
    if (link) identityFeedback('Saving your Google connection…', 'pending');
    await api('account/identity', 'POST', { idToken, mode: link ? 'link' : 'login' });
    if (link) await finishIdentityConnection('google.com');
    else location.assign(postGoogleDestination());
  } catch (error) {
    const message = error.status ? error.message : identityError(error);
    identityFeedback(message, 'error');
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.innerHTML = previous;
  }
}

function phoneLogin(mode = 'login') {
  let challenge = null;
  const form = openDialog(mode === 'link' ? 'Connect your phone' : 'Sign in with your phone', 'We will send a one-time verification code.', `
    <label class="field" for="auth-phone">Phone number, including country code</label>
    <input class="input" id="auth-phone" name="phone" type="tel" autocomplete="tel" placeholder="+1 202 555 0123" maxlength="25" required>
    <p class="field-hint">By continuing, you agree to receive an SMS verification code. Standard messaging rates may apply. Google processes this number for verification and abuse prevention.</p>
    <div id="phone-recaptcha"></div>
    <div id="phone-code-group" hidden><label class="field" for="auth-code">Verification code</label><input class="input" id="auth-code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6"><p class="field-hint">Enter the six-digit code sent to your phone.</p></div>`, 'Send code', async currentForm => {
    try {
      if (!challenge) {
        const phone = currentForm.elements.phone.value.replace(/[\s()-]/g, '');
        if (!/^\+[1-9]\d{6,14}$/.test(phone)) throw new Error('Enter a valid phone number starting with + and its country code.');
        challenge = await sendPhoneCode(phone, document.querySelector('#phone-recaptcha'));
        if (!dialog.open || !currentForm.isConnected) { challenge.clear(); return; }
        currentForm.elements.phone.readOnly = true;
        document.querySelector('#phone-code-group').hidden = false;
        currentForm.elements.code.required = true;
        currentForm.querySelector('[type="submit"]').textContent = 'Verify code';
        currentForm.elements.code.focus();
        return;
      }
      const idToken = await challenge.confirm(currentForm.elements.code.value);
      await api('account/identity', 'POST', { idToken, mode });
      dialog.close();
      if (mode === 'link') await finishIdentityConnection('phone');
      else location.assign(postGoogleDestination());
    } catch (error) {
      if (typeof error.code === 'string' && error.code.startsWith('auth/')) throw new Error(identityError(error));
      throw error;
    }
  });
  dialog.addEventListener('close', () => { challenge?.clear(); form.reset(); }, { once: true });
}

function postGoogleDestination() {
  const query = new URLSearchParams(location.search);
  const personalInvite = query.get('invite');
  if (/^[a-f0-9]{64}$/.test(personalInvite||'')) return '/workspaces?invite='+personalInvite;
  const invite = query.get('project') || query.get('join');
  return '/workspaces' + (invite && /^[A-Za-z0-9-]{3,32}$/.test(invite) ? '?join=' + encodeURIComponent(invite.toUpperCase()) : '');
}

function renderAccountLogin(register = false, message = '') {
  app.innerHTML = `<main class="signin" id="main-content">
    <div class="signin-header"><a href="/" class="brand-home" aria-label="WorkManaGVi home">${brand()}</a><div class="header-actions">${themeSwitch()}<a class="button secondary home-link" href="/" aria-label="Home">${icon('arrowLeft', 16)} <span>Home</span></a></div></div>
    <div class="auth-layout">${authStory()}<div class="signin-card google-entry-card">
      <span class="auth-role-label">${icon('shield', 16)} STEP 1 / SIGN IN</span>
      <h1>Sign in to WorkManaGVi</h1>
      <p>Continue with Google to get started. You will choose Developer or Mediator after signing in.</p>
      ${message ? `<p class="entry-message" role="status">${escape(message)}</p>` : ''}
      <div class="identity-options"><button class="button secondary identity-google" type="button" data-action="identity-google" data-mode="login" ${identityEnabled ? '' : 'disabled'}>${googleMark()} Continue with Google</button></div>
      <p id="identity-feedback" class="entry-message" role="status" hidden></p>
      ${identityEnabled ? '' : '<p class="entry-message" role="alert">Google sign-in is currently unavailable. Please refresh and try again.</p>'}
      <ol class="entry-steps" aria-label="Getting started"><li><span>1</span> Sign in with Google</li><li><span>2</span> Choose Developer or Mediator</li><li><span>3</span> Create or open your workspace</li></ol>
      <p class="account-access-note">Already have projects? Use your connected Google account. Older username-based workspaces can be recovered after Google sign-in.</p>
    </div></div>
  </main>`;
}

async function renderAccountWorkspaces() {
  const [account, data] = await Promise.all([api('account/session'), api('account/workspaces')]);
  if (!account.googleAuthenticated) return renderAccountLogin(false, 'Continue with Google to access your workspaces.');
  workspaceCards = data.workspaces;
  const name = account.identities.find(identity => identity.display_name)?.display_name || account.identities.find(identity => identity.email)?.email || account.identities.find(identity => identity.phone)?.phone || account.username;
  app.innerHTML = `<main class="workspace-hub" id="main-content">
    <header class="hub-header"><a class="brand-home" href="/" aria-label="WorkManaGVi home">${brand()}</a><div class="header-actions">${themeSwitch()}<button class="button secondary top-action" data-action="account-sign-out" aria-label="Sign out">${icon('logout', 16)} <span class="sign-out-label">Sign out</span></button></div></header>
    <section class="hub-intro"><div><p class="eyebrow">YOUR WORKMANAGVI ACCOUNT</p><h1>All your workspaces.</h1><p class="hub-greeting">Signed in as ${escape(name)}. Pick up where you left off.</p></div></section>
    <section class="role-section" aria-labelledby="role-title"><p class="eyebrow">STEP 2 / CHOOSE HOW TO WORK</p><h2 id="role-title">Developer or Mediator?</h2><div class="role-choices">
      <article class="role-choice"><span class="role-symbol">${icon('shield', 23)}</span><h3>Developer</h3><p>Create client tables, manage projects, and share work with mediators.</p><button class="button secondary" data-action="choose-developer">Continue as Developer ${icon('chevronRight', 15)}</button></article>
      <article class="role-choice"><span class="role-symbol mediator">${icon('users', 23)}</span><h3>Mediator</h3><p>Join an invited workspace, update client details, and keep work moving.</p><button class="button secondary" data-action="choose-mediator">Continue as Mediator ${icon('chevronRight', 15)}</button></article>
    </div><div class="role-next-step" id="role-next-step" hidden></div></section>
    <div id="hub-invitation"></div><div class="saved-workspaces-heading"><h2>Your workspaces</h2><p>Open a saved workspace below, or choose a role to create or join one.</p></div>
    <div class="hub-filterbar"><div class="hub-filters" role="group" aria-label="Filter workspaces"><button data-hub-filter="all" aria-pressed="true">All <span>${data.workspaces.length}</span></button><button data-hub-filter="developer" aria-pressed="false">Created <span>${data.workspaces.filter(item => item.role === 'developer').length}</span></button><button data-hub-filter="mediator" aria-pressed="false">Joined <span>${data.workspaces.filter(item => item.role === 'mediator').length}</span></button></div><label class="search hub-search">${icon('search', 16)}<input type="search" id="workspace-search" placeholder="Search workspaces" aria-label="Search workspaces"></label></div>
    <section id="workspace-cards" class="workspace-cards" aria-label="Your workspaces"></section><p class="hub-count" id="hub-count" aria-live="polite"></p>
    <section class="hub-account"><div><p class="eyebrow">SIGN-IN & ACCESS</p><h2>Your work stays with your account.</h2><p>Join a workspace once with its project ID and password. It will appear here whenever you sign in, while you have access.</p></div><div class="hub-account-methods">${connectedMethods(account.identities)}${identityButtons(true, '', account.identities)}<p id="identity-feedback" class="identity-feedback" role="status" hidden></p>${identityEnabled || account.identities.length ? `<p class="field-hint">${account.identities.length ? 'Your connected sign-in methods are saved to this WorkManaGVi account.' : 'Connect a sign-in method to keep the same workspaces when you use Google or your phone.'}</p>` : ''}</div></section>
    <section class="hub-recovery"><div><h2>Have an older WorkManaGVi account?</h2><p>Recover its workspaces using your previous username and password.</p></div><button class="button secondary" data-action="recover-workspaces">Recover existing workspaces</button></section>
  </main>`;
  let filter = 'all';
  const paint = () => {
    const text = document.querySelector('#workspace-search').value.trim().toLowerCase();
    const visible = data.workspaces.filter(item => (filter === 'all' || item.role === filter) && (item.name + ' ' + item.code).toLowerCase().includes(text));
    document.querySelector('#workspace-cards').innerHTML = visible.length ? visible.map(workspaceCard).join('') : `<div class="hub-empty">${icon('folder', 29)}<h2>${data.workspaces.length ? 'No matching workspaces' : 'Your next project starts here.'}</h2><p>${data.workspaces.length ? 'Try a different search or filter.' : 'Choose Developer to create your first workspace, or Mediator to join an invitation.'}</p></div>`;
    document.querySelector('#hub-count').textContent = `${visible.length} ${visible.length === 1 ? 'workspace' : 'workspaces'}${filter === 'all' && !text ? '' : ' shown'}`;
  };
  document.querySelector('#workspace-search').addEventListener('input', paint);
  document.querySelectorAll('[data-hub-filter]').forEach(button => button.addEventListener('click', () => {
    filter = button.dataset.hubFilter;
    document.querySelectorAll('[data-hub-filter]').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
    paint();
  }));
  const chooseRole = role => {
    filter = role;
    document.querySelectorAll('[data-hub-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.hubFilter === role)));
    document.querySelectorAll('.role-choice').forEach(card => card.classList.toggle('selected', Boolean(card.querySelector(`[data-action="choose-${role}"]`))));
    const next = document.querySelector('#role-next-step');next.hidden = false;
    next.innerHTML = role === 'developer'
      ? `<div><h3>Developer workspace</h3><p>Create a new project or open one of your developer workspaces below.</p></div><a class="button primary" href="/developer?create=1">${icon('plus', 17)} Create workspace</a>`
      : `<div><h3>Mediator workspace</h3><p>Join with the project ID and password from your developer, or open a saved invitation below.</p></div><button class="button primary" data-action="join-workspace">${icon('link', 17)} Join workspace</button>`;
    paint();
    next.scrollIntoView({ block: 'nearest' });
  };
  document.querySelector('[data-action="choose-developer"]').addEventListener('click', () => chooseRole('developer'));
  document.querySelector('[data-action="choose-mediator"]').addEventListener('click', () => chooseRole('mediator'));
  const invitation = new URLSearchParams(location.search).get('join');
  if (invitation && /^[A-Za-z0-9-]{3,32}$/.test(invitation)) chooseRole('mediator');
  paint();
  workflows.invitation();
  return account;
}

function workspaceCard(item) {
  const url = `/${item.role}?workspace=${encodeURIComponent(item.id)}`;
  const id = `workspace-menu-${item.id}`;
  const owner = item.role === 'developer';
  return `<article class="workspace-card">
    <div class="workspace-card-top"><span class="workspace-card-icon">${icon('folder', 21)}</span><span class="workspace-role ${item.role}">${owner ? 'Developer' : 'Mediator'}</span>
      <div class="workspace-card-actions"><button class="icon-button workspace-menu-toggle" type="button" data-action="workspace-menu" aria-label="Actions for ${escape(item.name)}" aria-haspopup="menu" aria-expanded="false" aria-controls="${id}">${icon('more', 20)}</button>
        <div class="workspace-menu" id="${id}" role="menu" aria-label="Actions for ${escape(item.name)}" hidden>
          <a role="menuitem" tabindex="-1" href="${url}&view=clients">${icon('pencil', 16)} Edit client records</a>
          ${owner ? `<a role="menuitem" tabindex="-1" href="${url}&view=control">${icon('sliders', 16)} Control</a><a role="menuitem" tabindex="-1" href="${url}&edit=table">${icon('table', 16)} Edit table</a><button role="menuitem" tabindex="-1" type="button" data-action="rename-workspace" data-workspace-id="${item.id}">${icon('pencil', 16)} Rename workspace</button><button role="menuitem" tabindex="-1" class="workspace-menu-danger" type="button" data-action="delete-workspace" data-workspace-id="${item.id}">${icon('trash', 16)} Delete workspace</button>` : `<button role="menuitem" tabindex="-1" class="workspace-menu-danger" type="button" data-action="leave-workspace" data-workspace-id="${item.id}">${icon('logout', 16)} Remove workspace</button>`}
        </div>
      </div>
    </div><p class="eyebrow">${escape(item.code)}</p><h2><a class="workspace-card-link" href="${url}">${escape(item.name)}</a></h2>
    <div class="workspace-card-bottom"><span>${item.recordCount} client ${item.recordCount === 1 ? 'record' : 'records'}</span><span>Open workspace ${icon('external', 15)}</span></div>
  </article>`;
}

function closeWorkspaceMenus(restoreFocus = false) {
  document.querySelectorAll('.workspace-menu:not([hidden])').forEach(menu => {
    menu.hidden = true;
    const toggle = menu.previousElementSibling;
    toggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus) toggle.focus();
  });
}

function toggleWorkspaceMenu(button) {
  const menu = document.getElementById(button.getAttribute('aria-controls'));
  const open = menu.hidden;
  closeWorkspaceMenus();
  if (open) {
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    menu.querySelector('[role="menuitem"]').focus();
  }
}

function renameWorkspace(button) {
  const item = workspaceCards.find(item => item.id === button.dataset.workspaceId);
  if (!item) return;
  closeWorkspaceMenus(true);
  openDialog('Rename workspace', 'The new name will appear for everyone in this workspace. The project ID stays the same.', `
    <label class="field" for="workspace-name">Workspace name</label><input class="input" id="workspace-name" name="name" required maxlength="80" value="${escape(item.name)}" autofocus>`, 'Save changes', async form => {
      await api('account/projects/' + item.id, 'PATCH', { name: new FormData(form).get('name'), expectedName: item.name });
      dialog.close();await renderAccountWorkspaces();
      document.querySelector(`[aria-controls="workspace-menu-${item.id}"]`)?.focus();
      notify('Workspace renamed.');
    });
}

function deleteWorkspace(button) {
  const item = workspaceCards.find(item => item.id === button.dataset.workspaceId);
  if (!item) return;
  closeWorkspaceMenus(true);
  openDialog('Delete workspace?', escape(`This permanently deletes “${item.name}”, its ${item.recordCount} client records, and access for every mediator. This cannot be undone.`), `
    <p class="field-hint">Type <strong>${escape(item.code)}</strong> to confirm.</p><label class="field" for="delete-workspace-code">Project ID</label><input class="input" id="delete-workspace-code" name="confirmationCode" required autocomplete="off" spellcheck="false" autofocus>`, 'Delete workspace', async form => {
      const confirmationCode = new FormData(form).get('confirmationCode');
      if (confirmationCode !== item.code) throw new Error('Enter the project ID exactly as shown to confirm.');
      await api('account/projects/' + item.id, 'DELETE', { confirmationCode });
      if (localStorage.getItem('relay-project') === item.id) localStorage.removeItem('relay-project');
      sharePasswords.delete(item.id);
      dialog.close();await renderAccountWorkspaces();notify('Workspace deleted.');
      document.querySelector('[data-action="choose-developer"]')?.focus();
    }, { danger: true });
}

function leaveWorkspace(button) {
  const item = workspaceCards.find(item => item.id === button.dataset.workspaceId);
  if (!item) return;
  closeWorkspaceMenus(true);
  openDialog('Remove workspace?', escape(`Remove “${item.name}” from your workspaces? The developer’s workspace and client records stay intact. You can rejoin later with its project ID and password.`), '', 'Remove workspace', async () => {
    await api('account/projects/' + item.id + '/membership', 'DELETE', {});
    dialog.close();await renderAccountWorkspaces();notify('Workspace removed from your account.');
    document.querySelector('[data-action="choose-mediator"]')?.focus();
  }, { danger: true });
}

function closeTableTools(restoreFocus=false) {
  document.querySelectorAll('.table-tools[open]').forEach(details=>{details.open=false;if(restoreFocus)details.querySelector('summary').focus({preventScroll:true});});
}
document.addEventListener('click', event => {
  if (!event.target.closest('.workspace-card-actions')) closeWorkspaceMenus();
  if (!event.target.closest('.table-tools')) closeTableTools();
  else if (event.target.closest('.table-tools-menu button, .table-tools-menu a')) closeTableTools(true);
});
document.addEventListener('focusin', event => { if(!event.target.closest('.table-tools'))closeTableTools(); });
document.addEventListener('keydown', event => {
  if(event.key==='Escape'&&document.querySelector('.table-tools[open]')){event.preventDefault();event.stopPropagation();closeTableTools(true);}
});
document.addEventListener('keydown', event => {
  const openMenu = document.querySelector('.workspace-menu:not([hidden])');
  if (!openMenu) return;
  if (event.key === 'Escape') { event.preventDefault();closeWorkspaceMenus(true);return; }
  if (event.key === 'Tab') { closeWorkspaceMenus(true);return; }
  if (!event.target.closest('.workspace-menu') || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const items = [...openMenu.querySelectorAll('[role="menuitem"]')];
  const index = items.indexOf(document.activeElement);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
  items[next].focus();
});

function joinWorkspace() {
  openDialog('Join a workspace', 'Enter the project credentials shared by your developer. This saves the workspace to your account.', `
    <label class="field" for="join-project">Project ID</label><input class="input" id="join-project" name="code" required maxlength="32" autocapitalize="characters" autocomplete="off" value="${escape(new URLSearchParams(location.search).get('join') || '')}">
    ${inputPassword('Project password', 'current-password')}`, 'Join workspace', async form => {
      await api('account/join', 'POST', Object.fromEntries(new FormData(form)));
      dialog.close();
      await renderAccountWorkspaces();
      notify('Workspace added to your account.');
    });
}

function recoverWorkspaces() {
  openDialog('Recover existing workspaces', 'Use the credentials from your older WorkManaGVi account. Its workspaces will be added to your current Google account.', `
    <label class="field" for="recover-username">Previous username</label><input class="input" id="recover-username" name="username" required maxlength="32" autocomplete="username" autocapitalize="none">
    ${inputPassword('Previous password', 'current-password')}`, 'Recover workspaces', async form => {
      const result = await api('account/recover', 'POST', Object.fromEntries(new FormData(form)));
      dialog.close();await renderAccountWorkspaces();notify(result.recovered ? 'Your existing workspaces have been recovered.' : 'There are no additional workspaces to recover.');
    });
}

function openDialog(title, description, content, buttonText, onSubmit, options = {}) {
  dialog.dataset.kind = options.kind || '';
  dialog.innerHTML = `<div class="dialog-heading">
    <div><h2 id="dialog-title">${escape(title)}</h2>${description ? `<p>${escape(description)}</p>` : ''}</div>
    <button class="icon-button" type="button" data-action="close-dialog" aria-label="Close dialog">${icon('x', 19)}</button>
  </div>
  <form id="dialog-form">
    <div class="dialog-content">${content}<p class="form-error" role="alert" hidden></p><p class="dialog-status" role="status" hidden></p></div>
    <div class="dialog-footer">
      <button class="button secondary" type="button" data-action="close-dialog">${onSubmit ? 'Cancel' : 'Done'}</button>
      ${onSubmit ? `<button class="button ${options.danger ? 'danger' : 'primary'}" type="submit">${escape(buttonText)}</button>` : ''}
    </div>
  </form>`;
  if (!dialog.open) dialog.showModal();
  const form = document.querySelector('#dialog-form');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (onSubmit) await submit(form, () => onSubmit(form));
  });
  return form;
}

async function submit(form, task) {
  const button = form.querySelector('[type="submit"]');
  const errorMessage = form.querySelector('.form-error');
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  errorMessage.hidden = true;
  try {
    await task();
  } catch (error) {
    errorMessage.textContent = error.message;
    errorMessage.hidden = false;
  } finally {
    button.removeAttribute('aria-busy');
    button.disabled = form.id === 'dialog-form' && dialog.dataset.kind === 'client-record' && !canEditRow(dialog.dataset.rowId);
  }
}

function createDialog() {
  const random = Array.from(crypto.getRandomValues(new Uint8Array(3)), byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
  openDialog('Create a project', 'Choose a project ID and password to share with your mediator.', `
    <label class="field" for="project-name">Project name</label>
    <input id="project-name" class="input" name="name" required maxlength="80" autofocus placeholder="e.g. Northstar Onboarding">
    <label class="field" for="project-code">Project ID</label>
    <input id="project-code" class="input" name="code" required minlength="3" maxlength="32" pattern="[A-Za-z0-9\\-]+" value="PRJ-${random}">
    ${inputPassword('Mediator password', 'new-password')}
    <p class="field-hint">Use at least 8 characters.</p>`, 'Create project', async form => {
    const fields = Object.fromEntries(new FormData(form));
    const created = await api('developer/projects', 'POST', fields);
    projects.unshift(created);
    updateProject(created);
    localStorage.setItem('relay-project', created.id);
    history.replaceState(null, '', '/developer?workspace=' + encodeURIComponent(created.id));
    section = 'overview';
    resetTable();
    dialog.close();
    renderWorkspace();
    notify('Project created.');
    sharePasswords.set(created.id, fields.password);
    shareDialog();
  });
}

function shareDialog() {
  if (!project.hasPassword) return passwordDialog(true);
  openDialog('Share project', 'Send the sign-in link and project password to your mediator.', `
    <label class="field">Project ID</label><div class="copy-field"><code>${escape(project.code)}</code><button type="button" class="button secondary" data-action="copy-id">${icon('copy', 16)} Copy ID</button></div>
    <label class="field">Mediator sign-in link</label><div class="copy-field"><span>${escape(mediatorUrl())}</span><button type="button" class="button secondary" data-action="copy-link">${icon('copy', 16)} Copy link</button></div>
    ${sharePasswords.has(project.id) ? `<button type="button" class="button secondary copy-invite" data-action="copy-invite">${icon('copy', 16)} Copy link and password</button>` : '<p class="field-hint">Use the password you set for this project. You can change it in Project access.</p>'}`);
}

function passwordDialog(thenShare = false) {
  openDialog(project.hasPassword ? 'Change mediator password' : 'Set mediator password',
    project.hasPassword ? 'Changing the password signs out mediators and removes saved mediator access. They can join again with the new password.' : 'Set a password before sharing access to this project.',
    `${inputPassword('New password', 'new-password')}<p class="field-hint">Use at least 8 characters.</p>`, 'Save password', async form => {
      const password = new FormData(form).get('password');
      updateProject(await api(routeKey() + '/password', 'PUT', { password }));
      sharePasswords.set(project.id, password);
      dialog.close();
      renderWorkspace();
      notify('Project password saved.');
      if (thenShare) shareDialog();
    });
}

function layoutDialog() {
  const original = project;
  const columns = original.columns.map(column => ({ ...column }));
  const form = openDialog('Edit table layout', 'Choose how many rows and columns your table needs.', `
    <div class="count-fields">
      <div><label class="field" for="row-count">Rows</label><input class="input" id="row-count" type="number" min="0" max="200" name="rows" required value="${original.rows.length}"></div>
      <div><label class="field" for="column-count">Columns</label><input class="input" id="column-count" type="number" min="1" max="20" name="columns" required value="${columns.length}"></div>
    </div>
    <div class="layout-heading"><strong>Columns</strong><span>Field type</span></div>
    <div id="column-fields"></div>
    <p class="field-hint">Existing values are kept. Date, email, and status fields require matching values.</p>
    <div id="layout-warning" class="layout-warning" hidden><p></p><label><input type="checkbox"> Confirm removal</label></div>
  `, 'Save layout', async () => {
    const count = Number(form.elements.columns.value);
    const rowCount = Number(form.elements.rows.value);
    const next = await api(routeKey() + '/layout', 'PUT', {
      columns: columns.slice(0, count),
      rowCount,
      schemaVersion: original.schemaVersion,
      rowsVersion: original.rowsVersion || 0,
    });
    updateProject(next);
    resetTable();
    dialog.close();
    renderWorkspace();
    notify('Table layout saved.');
  });
  const columnParent = document.querySelector('#column-fields');
  const warning = document.querySelector('#layout-warning');
  const confirmation = warning.querySelector('input');
  const renderFields = () => {
    const count = Number(form.elements.columns.value);
    if (!form.elements.columns.validity.valid) return;
    while (columns.length < count) columns.push({ name: 'Column ' + (columns.length + 1), type: 'text' });
    columnParent.innerHTML = columns.slice(0, count).map((column, index) => `
      <div class="column-field"><span>${index + 1}</span>
        <input class="input" required maxlength="60" aria-label="Column ${index + 1} name" data-name-index="${index}" value="${escape(column.name)}">
        <select class="input" aria-label="Column ${index + 1} type" data-type-index="${index}">
          ${Object.entries(types).map(([key, name]) => `<option value="${key}" ${column.type === key ? 'selected' : ''}>${name}</option>`).join('')}
        </select>
      </div>`).join('');
  };
  function showWarning() {
    const rowsToRemove = Math.max(0, original.rows.length - Number(form.elements.rows.value));
    const colsToRemove = Math.max(0, original.columns.length - Number(form.elements.columns.value));
    const removals = [];
    if (rowsToRemove) removals.push(`${rowsToRemove} ${rowsToRemove === 1 ? 'row' : 'rows'}`);
    if (colsToRemove) removals.push(`${colsToRemove} ${colsToRemove === 1 ? 'column' : 'columns'}`);
    warning.hidden = removals.length === 0;
    confirmation.checked = false;
    confirmation.required = !warning.hidden;
    warning.querySelector('p').textContent = `Saving will remove ${removals.join(' and ')} and any data they contain.`;
  }
  form.elements.columns.addEventListener('change', () => { renderFields(); showWarning(); });
  form.elements.rows.addEventListener('input', showWarning);
  columnParent.addEventListener('input', event => {
    const { nameIndex, typeIndex } = event.target.dataset;
    if (nameIndex !== undefined) columns[nameIndex].name = event.target.value;
    if (typeIndex !== undefined) columns[typeIndex].type = event.target.value;
  });
  renderFields();
}

function recordDialog(row) {
  if (!canEditRow(row?.id)) { notify('This row is view-only. Ask the developer to update Control.');return; }
  const original = project;
  const fields = original.columns.map(column => {
    const value = row?.values[column.id] || '';
    const name = 'field-' + column.id;
    const editable = !row || canEditCell(row.id, column.id);
    const attributes = `data-edit-column="${column.id}" ${editable ? '' : 'disabled'}`;
    const label = `<label class="field" for="${name}">${escape(column.name)}${editable ? '' : '<span class="field-locked">View only</span>'}</label>`;
    if (column.type === 'status') {
      return label + `<select class="input" id="${name}" name="${name}" ${attributes}><option value="">Select a status</option>
        ${statuses.map(status => `<option ${value === status ? 'selected' : ''}>${status}</option>`).join('')}</select>`;
    }
    const type = column.type === 'phone' ? 'tel' : column.type;
    return label + `<input id="${name}" class="input" type="${type}" name="${name}" maxlength="500" value="${escape(value)}" ${attributes}>`;
  }).join('');
  openDialog(row ? 'Edit client record' : 'Add a client', '', fields + (isMediator ? `<fieldset class="control-fieldset"><legend>Change context</legend><label class="control-check"><input type="checkbox" name="suggest"> Suggest changes for developer review</label><p class="field-hint">Fields marked for approval always go to Reviews.</p><label class="field" for="edit-reason">Reason (required for suggestions)</label><textarea id="edit-reason" class="input" name="reason" maxlength="1000"></textarea><label class="field" for="edit-evidence">Evidence link (optional)</label><input id="edit-evidence" class="input" name="evidence" type="url"></fieldset>` : ''), row ? 'Save changes' : 'Add client', async form => {
    const values = Object.fromEntries(original.columns.filter(column => !row || canEditCell(row.id, column.id)).map(column => [column.id, form.elements['field-' + column.id].value]));
    if (!Object.values({ ...row?.values, ...values }).some(value => value.trim())) throw new Error('Fill in at least one client field.');
    const next = await api(routeKey() + '/rows' + (row ? '/' + row.id : ''), row ? 'PATCH' : 'POST', {
      schemaVersion: original.schemaVersion,
      rowVersion: row?.version || 0,
      reason:form.elements.reason?.value, evidence:form.elements.evidence?.value, suggest:form.elements.suggest?.checked||false,
      values,
    });
    updateProject(next);
    if (!row) {
      resetTable();
      page = Math.ceil(next.rows.length / perPage);
    }
    dialog.close();
    renderWorkspace();
    notify(next.suggestionPending ? 'Suggestion sent for developer approval.' : row ? 'Client record saved.' : 'Client added.');
  });
  dialog.dataset.kind = 'client-record';dialog.dataset.rowId = row?.id || '';
}

function bulkDelete() {
  const count = selected.size;
  openDialog(count === 1 ? 'Delete this record?' : `Delete ${count} records?`, 'This permanently removes the selected client details.', '', 'Delete records', async () => {
    updateProject(await api(routeKey() + '/rows', 'PUT', { ids: [...selected], schemaVersion: project.schemaVersion }));
    selected.clear();
    dialog.close();
    renderWorkspace();
    notify('Selected records deleted.');
  }, { danger: true });
}

async function copy(text, message) {
  try {
    if (!navigator.clipboard) throw new Error();
    await navigator.clipboard.writeText(text);
  } catch {
    const scratch = document.createElement('textarea');
    scratch.value = text;
    scratch.style.position = 'fixed';
    scratch.style.opacity = '0';
    (dialog.open ? dialog : app).append(scratch);
    scratch.select();
    const copied = document.execCommand('copy');
    scratch.remove();
    if (!copied) return notify('Copy is unavailable in this browser.');
  }
  notify(message);
}

function setNavigation(open) {
  document.querySelector('.shell')?.classList.toggle('nav-open', open);
  const workspace = document.querySelector('.main-area');
  if (workspace) workspace.inert = open;
  document.querySelector('.nav-toggle')?.setAttribute('aria-expanded', String(open));
  const scrim = document.querySelector('.nav-scrim');
  if (scrim) scrim.hidden = !open;
  document.querySelector(open ? '.mobile-close' : '.nav-toggle')?.focus();
}

const actions = {
  'replay-intro': () => playLogoIntro(true),
  'account-login': () => renderAccountLogin(),
  'recover-workspaces': recoverWorkspaces,
  control: () => navigateWorkspaceSection('control'),
  'refresh-control': () => { controlState = null;loadControl(project.id); },
  'workspace-people': openWorkspacePeople,
  'mediator-edit-access': toggleMediatorEditing,
  'workspace-menu': toggleWorkspaceMenu,
  'rename-workspace': renameWorkspace,
  'delete-workspace': deleteWorkspace,
  'leave-workspace': leaveWorkspace,
  'identity-google': googleLogin,
  'identity-phone': button => phoneLogin(button.dataset.mode),
  'join-workspace': joinWorkspace,
  'account-sign-out': async button => {
    button.disabled = true;
    try {
      await api('account/sign-out', 'POST', {});
      location.replace('/workspaces');
    } catch (error) { notify(error.message); button.disabled = false; }
  },
  'developer-login': () => renderDeveloperSignIn(),
  'developer-register': () => renderDeveloperSignIn(true),
  create: createDialog,
  share: shareDialog,
  password: () => passwordDialog(),
  layout: layoutDialog,
  add: () => recordDialog(),
  'bulk-delete': bulkDelete,
  'close-dialog': () => dialog.close(),
  'open-nav': () => setNavigation(true),
  'close-nav': () => setNavigation(false),
  prev: () => { page -= 1; renderRows(); document.querySelector('[data-action="prev"]:not(:disabled), [data-action="next"]:not(:disabled)')?.focus(); },
  next: () => { page += 1; renderRows(); document.querySelector('[data-action="next"]:not(:disabled), [data-action="prev"]:not(:disabled)')?.focus(); },
  'copy-id': () => copy(project.code, 'Project ID copied.'),
  'copy-link': () => copy(mediatorUrl(), 'Sign-in link copied.'),
  'copy-invite': () => copy(`Project: ${project.name}\nSign-in link: ${mediatorUrl()}\nProject ID: ${project.code}\nPassword: ${sharePasswords.get(project.id)}`, 'Invitation copied.'),
  'toggle-password': button => {
    const input = button.previousElementSibling;
    const reveal = input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(reveal));
    button.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
    button.innerHTML = icon(reveal ? 'eyeOff' : 'eye', 19);
  },
  'sign-out': async button => {
    button.disabled = true;
    try {
      await api('account/sign-out', 'POST', {});
      project = null;
      projects = [];
      sharePasswords.clear();
      location.replace('/workspaces');
    } catch (error) {
      notify(error.message);
      button.disabled = false;
    }
  },
};

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.action) return actions[button.dataset.action]?.(button);
  if (button.dataset.section) {
    navigateWorkspaceSection(button.dataset.section);
  }
  if (button.dataset.project && button.dataset.project !== project?.id) {
    project = projects.find(item => item.id === button.dataset.project);
    localStorage.setItem('relay-project', project.id);
    history.replaceState(null, '', '/developer?workspace=' + encodeURIComponent(project.id));
    resetTable();
    section = 'overview';
    renderWorkspace();
  }
  if (button.dataset.rowEdit) recordDialog(project.rows.find(row => row.id === button.dataset.rowEdit));
});

document.addEventListener('input', event => {
  if (event.target.id !== 'search') return;
  query = event.target.value;
  page = 1;
  renderRows();
});

document.addEventListener('change', async event => {
  const input = event.target;
  if (input.dataset.statusRow) {
    if (statusSavePending || !canEditCell(input.dataset.statusRow, input.dataset.statusColumn)) return;
    const row = project.rows.find(item => item.id === input.dataset.statusRow);
    if (!row) return;
    if (isMediator && project.reviewColumnIds?.includes(input.dataset.statusColumn)) { input.value=row.values[input.dataset.statusColumn]||'';recordDialog(row);return; }
    statusSavePending = true;
    document.querySelectorAll('.inline-status').forEach(select => { select.disabled = true; });
    try {
      updateProject(await api(routeKey() + '/rows/' + row.id, 'PATCH', { schemaVersion: project.schemaVersion, rowVersion: row.version || 0, values: { ...row.values, [input.dataset.statusColumn]: input.value } }));
      renderWorkspace();
      notify('Status updated.');
    } catch (error) { input.value = row.values[input.dataset.statusColumn] || ''; document.querySelectorAll('.inline-status').forEach(select => { select.disabled = !canEditRows(); }); notify(error.message); }
    finally { statusSavePending = false;paintEditingPermission(); }
    return;
  }
  if (input.id === 'status-filter') {
    statusFilter = input.value;
    page = 1;
    renderRows();
  }
  if (input.dataset.rowCheck) {
    if (input.checked) selected.add(input.dataset.rowCheck);
    else selected.delete(input.dataset.rowCheck);
    updateSelection();
  }
  if (input.id === 'select-all') {
    document.querySelectorAll('[data-row-check]').forEach(checkbox => {
      checkbox.checked = input.checked;
      if (input.checked) selected.add(checkbox.dataset.rowCheck);
      else selected.delete(checkbox.dataset.rowCheck);
    });
    updateSelection();
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && document.querySelector('.nav-open')) setNavigation(false);
});

async function boot() {
  if(location.pathname==='/request'){const {mountRequestPage}=await import('/task-ui.js');await mountRequestPage(app);return;}
  if (!isMediator && !isDeveloper && !isAccount) {
    renderLanding();
    if (location.pathname === '/') playLogoIntro();
    return;
  }
  await loadIdentityOptions();
  try {
    let account;
    try { account = await api('account/session'); }
    catch (error) {
      if (error.status === 401) return renderAccountLogin(false, error.code === 'session_expired' ? error.message : '');
      throw error;
    }
    if (!account.googleAuthenticated) return renderAccountLogin(false, 'Continue with Google to access your workspaces.');
    if (isAccount) { await renderAccountWorkspaces(); return; }
    const params = new URLSearchParams(location.search);
    const workspaceId = params.get('workspace');
    if (isMediator) {
      if (!workspaceId) { location.replace(postGoogleDestination()); return; }
      project = await api('mediator/session?projectId=' + encodeURIComponent(workspaceId));
    } else {
      if (!workspaceId && params.get('create') !== '1') { location.replace('/workspaces'); return; }
      await loadDeveloperWorkspace();
    }
    if (navigation.some(n=>n[0]===params.get('view')) && (isDeveloper || ['clients','work','today','reviews','pipeline'].includes(params.get('view')))) section = params.get('view');
    if (isMediator) section = ['clients','work','reviews','pipeline','today'].includes(params.get('view')) ? params.get('view') : 'clients';
    if (params.get('edit') === 'table') section = 'clients';
    renderWorkspace();
    if (isDeveloper && params.get('edit') === 'table') layoutDialog();
    if (isDeveloper && params.get('create') === '1') createDialog();
  } catch (error) {
    app.innerHTML = `<main class="error-page">${brand()}<h1>Couldn’t load your workspace</h1><p>${escape(error.message)}</p><a class="button primary" href="">Try again</a></main>`;
  }
}

if (isDeveloper || isMediator || isAccount) {
  window.addEventListener('pagehide', () => {
    stopWorkspacePresence();
    if (dialog.open) dialog.close();
    dialog.replaceChildren();
    app.replaceChildren();
    toast.hidden = true;
    project = null;
    projects = [];
    sharePasswords.clear();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) boot();
  });
}

const workflows = createWorkflows({api,escape,openDialog,notify,project:()=>project,update:updateProject,close:()=>dialog.close()});
boot();
