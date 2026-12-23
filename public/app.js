import { featureStrip, mountFeatureStrip } from '/feature-strip.js';
import { workflowShowcase, mountWorkflowShowcase } from '/workflow-showcase.js';
import { createWorkflows } from '/workflows.js';
import { allStatuses, closingStatuses, statusChoices } from '/lead-status.js';
import { dueLabel, isLate, showDate } from '/dates.js';
import { canTake, canWorkOn, loadLeads, mountBoard, openLead, personName, saveLead } from '/board-ui.js';
import { mountHome } from '/home-ui.js';
import { mountTeam, roleHelp, roleNames } from '/team-ui.js';
import { mountHistory, mountSettings } from '/settings-ui.js';
import { mountPaste } from '/paste-ui.js';
import { prepareIdentity, googleSignIn, sendPhoneCode, identityError } from '/identity.js';
const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#toast');
const isMediator = location.pathname === '/mediator';
const isDeveloper = location.pathname === '/developer';
const isAccount = location.pathname === '/workspaces';
let identityEnabled = false;
let phoneIdentityEnabled = false;
const types = { text: 'Text', email: 'Email', phone: 'Phone', date: 'Date', status: 'Status' };
const perPage = 50;
const iconPaths = {
  home: '<path d="m3.5 11 8.5-7 8.5 7M6 9.5V20h12V9.5M10 20v-6h4v6"/>',
  bell: '<path d="M6 16V10a6 6 0 1 1 12 0v6l2 2H4l2-2Zm4 4.5a2.2 2.2 0 0 0 4 0"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  tasks: '<path d="m4 6.5 1.7 1.7L9 5M4 16.5l1.7 1.7L9 15M12.5 7H20m-7.5 10H20"/>',
  hand: '<circle cx="12" cy="12" r="8.7"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .8-1 1.6m0 2.9v.1"/>',
  paste: '<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><rect x="8.5" y="2.5" width="7" height="4.5" rx="1"/><path d="M12 10.5v6m-2.6-2.4 2.6 2.6 2.6-2.6"/>',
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
let section = 'home';
let tab = '';
let sort = null;
let leadInfo = null;
let pageRefresh = null;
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
  return '<a class="brand brand-home" href="/" aria-label="WorkManaGVi home"><svg class="brand-mark" width="34" height="34" viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M12 18 22 46 32 26 42 46 52 18" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="18" r="2.5" fill="currentColor"/><circle cx="52" cy="18" r="2.5" fill="currentColor"/></svg><span class="brand-wordmark">Work<span class="brand-accent">ManaGVi</span></span></a>';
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
    // Access changed while the page was open: fetch the new access right away.
    if (['edit_permission_required', 'edit_scope_required'].includes(data.code) && presenceTracker) setTimeout(() => presenceTracker && pollWorkspaceActivity(presenceTracker));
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
  if (!isMediator) projects = projects.map(item => item.id === next.id ? next : item);
}

const role = () => project?.role;
const manages = () => ['owner', 'admin'].includes(role());
const addsLeads = () => manages() || role() === 'member';

async function reload() {
  const { id } = project, { project: next } = await api('account/projects/' + id);
  if (project?.id === id) updateProject(next);
}

function resetTable() {
  query = '';
  statusFilter = '';
  page = 1;
  sort = null;
  selected.clear();
}

function routeKey() {
  return (isMediator ? 'mediator' : 'developer') + '/projects/' + project.id;
}

const navigation = [['home', 'home', 'Home'], ['leads', 'table', 'Leads'], ['tasks', 'tasks', 'Tasks'], ['team', 'users', 'Team'], ['settings', 'sliders', 'Settings']];
// Links saved before the menu was shortened still open the right page.
const oldViews = { overview: ['home'], today: ['home'], clients: ['leads'], pipeline: ['leads', 'board'], reviews: ['leads', 'suggestions'], import: ['leads', 'file'], work: ['tasks'], access: ['team'], control: ['settings', 'access'], history: ['settings', 'history'] };
const tabs = {
  leads: () => [['', 'Table'], ['board', 'Board'], ...(manages() || role() === 'custom' ? [['suggestions', 'Suggestions']] : [])],
  settings: () => [['', 'General'], ['history', 'Change history'], ...(role() === 'owner' ? [['access', 'Limits']] : [])],
};
const hiddenTabs = { leads: () => [...(addsLeads() ? ['add'] : []), ...(manages() ? ['file'] : [])], settings: () => [] };

function openView(view, nextTab) {
  [section, tab] = oldViews[view] ? [oldViews[view][0], oldViews[view][1] || ''] : [navigation.some(([key]) => key === view) ? view : 'home', nextTab || ''];
  if (section === 'settings' && !manages()) section = 'home';
  if (tab && ![...(tabs[section]?.() || []).map(([key]) => key), ...(hiddenTabs[section]?.() || [])].includes(tab)) tab = section === 'leads' && tab === 'file' && addsLeads() ? 'add' : '';
}

function sidebar() {
  const link = ([key, symbol, label]) => `<button class="nav-link ${section === key ? 'active' : ''}" data-section="${key}" ${section === key ? 'aria-current="page"' : ''}>${icon(symbol)} <span>${label}</span></button>`;
  return `<aside class="sidebar" id="sidebar">
    <div class="sidebar-top">${brand()}<button class="mobile-close icon-button" aria-label="Close menu" data-action="close-nav">${icon('x')}</button></div>
    ${project ? `<nav aria-label="Project">
      <p class="nav-label project-title" title="${escape(project.name)}">${escape(project.name)}</p>
      ${navigation.filter(([key]) => key !== 'settings' || manages()).map(link).join('')}
    </nav>` : ''}
    <nav class="project-nav" aria-label="Projects">
      ${projectsForSidebar().length > 1 ? `<p class="nav-label">OTHER PROJECTS</p>${projectsForSidebar().filter(item => item.id !== project?.id).map(item => `<button class="project-link" data-project="${item.id}" title="${escape(item.name)}">${icon('folder', 16)} <span>${escape(item.name)}</span></button>`).join('')}` : ''}
      <a class="nav-link workspace-home" href="/workspaces">${icon('grid', 17)} <span>All projects</span></a>
      ${isMediator ? '' : `<button class="nav-link" data-action="create">${icon('plus', 17)} <span>New project</span></button>`}
    </nav>
    ${project ? `<div class="sidebar-bottom"><span class="profile-icon">${icon('user', 18)}</span><div><strong>${roleNames[role()] || 'Viewer'}</strong><small>Your role here</small></div></div>` : ''}
  </aside>`;
}

function projectsForSidebar() {
  return isMediator ? [project] : projects;
}

function topbar() {
  return `<header class="topbar">
    <div class="breadcrumbs">
      <button class="nav-toggle icon-button" data-action="open-nav" aria-label="Open menu" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button>
      <span class="breadcrumb-root">${escape(project?.name || 'Projects')}</span>
      ${project ? `<span class="breadcrumb-chevron">${icon('chevronRight', 14)}</span><strong>${navigation.find(([key]) => key === section)[2]}</strong>` : ''}
    </div>
    <div class="topbar-actions">${project ? `<button type="button" class="workspace-activity" data-section="team" title="People in this project"><span class="activity-dot"></span><span class="activity-live">…</span></button><button type="button" class="icon-button bell" data-action="open-updates" aria-label="Updates">${icon('bell', 19)}<span class="bell-count" hidden></span></button>` : ''}${themeSwitch()}<button class="button secondary top-action" data-action="sign-out" aria-label="Sign out">${icon('logout', 16)} <span class="sign-out-label">Sign out</span></button></div>
  </header>`;
}

function firstStatusColumn() {
  return project.columns.find(column => column.type === 'status');
}

const pageHeading = (title, text = '', actions = '') => `<div class="page-heading page-heading-row"><div><h1>${escape(title)}</h1>${text ? `<p>${escape(text)}</p>` : ''}</div>${actions ? `<div class="heading-actions">${actions}</div>` : ''}</div>`;
const pageTabs = () => `<div class="page-tabs" role="group" aria-label="${section === 'leads' ? 'Lead views' : 'Settings'}">${tabs[section]().map(([key, label]) => `<button type="button" data-tab-open="${key}" aria-pressed="${tab === key}">${label}</button>`).join('')}</div>`;
const addButtons = () => addsLeads() ? `<button type="button" class="button primary" data-action="paste">${icon('paste', 17)} Paste from Excel</button><button type="button" class="button secondary" data-action="add">${icon('plus', 17)} Add a lead</button>` : '';

function table() {
  return `<section class="table-card" aria-label="Leads">
    <p id="workspace-readonly" class="workspace-readonly" role="status" hidden></p>
    <div class="table-toolbar">
      <label class="search">${icon('search', 18)}<input id="search" type="search" placeholder="Search leads" aria-label="Search leads" value="${escape(query)}"></label>
      <label class="status-filter">${icon('filter', 16)}<select id="status-filter" aria-label="Show leads"></select>${icon('chevronDown', 13)}</label>
      <button id="bulk-delete" class="button danger-text" data-action="bulk-delete" hidden>${icon('trash', 16)} <span></span></button>
      ${manages() ? `<button type="button" class="button secondary table-columns" data-action="layout">${icon('sliders', 16)} Edit columns</button>` : ''}
    </div>
    <div id="table-body"></div>
  </section>`;
}

const info = rowId => leadInfo?.projectId === project.id ? leadInfo.byId.get(rowId) : null;
const statusOf = row => firstStatusColumn() ? row.values[firstStatusColumn().id] || '' : info(row.id)?.stage || '';

function paintStatusFilter() {
  const select = document.querySelector('#status-filter');
  if (!select) return;
  const counts = new Map();
  for (const row of project.rows) counts.set(statusOf(row), (counts.get(statusOf(row)) || 0) + 1);
  const used = allStatuses.filter(status => statusChoices().includes(status) || counts.has(status));
  select.innerHTML = `<option value="">All leads (${project.rows.length})</option>${leadInfo?.projectId === project.id ? `<option value="@mine" ${statusFilter === '@mine' ? 'selected' : ''}>My leads</option><option value="@free" ${statusFilter === '@free' ? 'selected' : ''}>Nobody works on it yet</option>` : ''}${used.map(status => `<option value="${status}" ${statusFilter === status ? 'selected' : ''}>${status} (${counts.get(status) || 0})</option>`).join('')}`;
}

function matchedRows() {
  const words = query.trim().toLowerCase();
  const rows = project.rows.filter(row => {
    const lead = info(row.id);
    if (statusFilter === '@mine' ? !lead || lead.assignee !== leadInfo.me : statusFilter === '@free' ? !lead || lead.assignee : statusFilter && statusOf(row) !== statusFilter) return false;
    return !words || [...Object.values(row.values), lead?.nextAction || '', lead?.assignee ? personName(leadInfo, lead.assignee) : ''].some(value => value.toLowerCase().includes(words));
  });
  if (!sort) return rows;
  const column = project.columns.find(item => item.id === sort.id), value = row => sort.id === '@status' ? statusOf(row) : sort.id === '@person' ? info(row.id)?.assignee ? personName(leadInfo, info(row.id).assignee) : '' : row.values[sort.id] || '';
  const byStatus = sort.id === '@status' || column?.type === 'status';
  // Empty cells stay at the bottom in both directions.
  return rows.map((row, index) => ({ row, index, key: value(row) })).sort((a, b) => Number(!a.key) - Number(!b.key) || (byStatus ? allStatuses.indexOf(a.key) - allStatuses.indexOf(b.key) : a.key.localeCompare(b.key, undefined, { numeric: true, sensitivity: 'base' })) * sort.direction || a.index - b.index).map(item => item.row);
}

function personCell(row) {
  const lead = info(row.id);
  if (!lead) return '<td class="missing-value">…</td>';
  if (!lead.assignee) return `<td>${canTake(leadInfo, lead) ? `<button type="button" class="button secondary take-button" data-take-lead="${row.id}">Take</button>` : '<span class="quiet">Nobody yet</span>'}</td>`;
  const late = isLate(lead.due) && !lead.complete && !closingStatuses.includes(lead.stage);
  return `<td class="person-cell"><strong>${escape(personName(leadInfo, lead.assignee))}</strong>${lead.due && !lead.complete ? `<small class="${late ? 'late' : ''}">${escape(dueLabel(lead.due))}</small>` : ''}</td>`;
}
function nextCell(row) {
  const lead = info(row.id);
  if (!lead) return '<td class="missing-value">…</td>';
  const text = lead.nextAction ? (lead.complete ? '✓ ' : '') + lead.nextAction : '';
  if (!canWorkOn(leadInfo, lead)) return text ? `<td title="${escape(text)}">${escape(text)}</td>` : '<td class="missing-value">—</td>';
  return `<td class="next-cell"><button type="button" class="link-button ${text ? '' : 'quiet'}" data-open-lead="${row.id}" title="${escape(text || 'Set the next step')}">${escape(text || 'Set next step')}</button></td>`;
}

function renderRows() {
  const target = document.querySelector('#table-body');
  if (!target) return;
  const matches = matchedRows();
  const totalPages = Math.max(1, Math.ceil(matches.length / perPage));
  page = Math.min(page, totalPages);
  const start = (page - 1) * perPage;
  const visible = matches.slice(start, start + perPage);
  const editing = canEditRows(), manager = manages(), ownStatus = !firstStatusColumn() && leadInfo?.projectId === project.id && project.rows.some(row => info(row.id)?.stage);
  const label = row => escape(row.values[project.columns[0]?.id] || 'lead');
  const statusCell = row => { const lead = info(row.id); return lead ? `<td><select class="inline-status" data-stage-row="${row.id}" ${canWorkOn(leadInfo, lead) ? '' : 'disabled'} aria-label="Status of ${label(row)}">${statusChoices(lead.stage).map(status => `<option ${status === lead.stage ? 'selected' : ''}>${status}</option>`).join('')}</select></td>` : '<td></td>'; };
  const heading = (id, name, extra = '') => `<th scope="col" ${extra} aria-sort="${sort?.id === id ? sort.direction > 0 ? 'ascending' : 'descending' : 'none'}"><button type="button" class="sort-button" data-sort="${escape(id)}">${escape(name)}<span aria-hidden="true">${sort?.id === id ? sort.direction > 0 ? '↑' : '↓' : ''}</span></button></th>`;
  const body = visible.map(row => `<tr>
    ${manager ? `<td class="selection"><input type="checkbox" aria-label="Select ${label(row)}" data-row-check="${row.id}" ${selected.has(row.id) ? 'checked' : ''}></td>` : ''}
    ${project.columns.map((column, index) => rowCell(row, column, index) + (index ? '' : (ownStatus ? statusCell(row) : '') + personCell(row) + nextCell(row))).join('')}
    ${editing ? `<td class="row-actions"><button class="icon-button row-edit" ${canEditRow(row.id) ? '' : 'disabled'} data-row-edit="${row.id}" aria-label="Edit ${label(row)}" title="Edit lead">${icon('pencil', 16)}</button></td>` : ''}
  </tr>`).join('');
  const empty = project.rows.length ? '<strong>No leads match</strong><p>Try another search or status.</p>' : `<strong>No leads yet</strong><p>${addsLeads() ? 'Copy your rows in Excel, then paste them here with Ctrl + V.' : 'Leads will show here when someone adds them.'}</p>${addsLeads() ? `<div class="empty-actions">${addButtons()}</div>` : ''}`;
  const scroll = target.querySelector('.table-scroll'), kept = scroll ? [scroll.scrollLeft, scroll.scrollTop] : [0, 0];
  const focus = document.activeElement?.closest?.('#table-body [data-status-row], #table-body [data-stage-row], #table-body [data-sort]')?.dataset;
  target.innerHTML = `<div class="table-scroll" tabindex="0" role="region" aria-label="Leads table"><table>
    <thead><tr>
      ${manager ? `<th class="selection" scope="col"><input type="checkbox" id="select-all" aria-label="Select all leads on this page" ${visible.length ? '' : 'disabled'}></th>` : ''}
      ${project.columns.map((column, index) => heading(column.id, column.name, index === 0 && column.type === 'text' ? 'class="name-column"' : '') + (index ? '' : (ownStatus ? heading('@status', 'Status') : '') + heading('@person', 'Who works on it') + '<th scope="col">Next step</th>')).join('')}
      ${editing ? '<th scope="col" class="row-actions"><span class="visually-hidden">Edit</span></th>' : ''}
    </tr></thead>
    <tbody>${body || `<tr><td colspan="${project.columns.length + 3 + Number(manager) + Number(ownStatus)}" class="empty-table"><span class="empty-icon">${icon('table', 22)}</span>${empty}</td></tr>`}</tbody>
    </table></div>
    <div class="table-footer">
      <span>${matches.length ? `Showing ${start + 1}–${start + visible.length} of ${matches.length} ${matches.length === 1 ? 'lead' : 'leads'}` : '0 leads'}</span>
      ${totalPages > 1 ? `<div class="pagination" role="group" aria-label="Pages">
        <button class="icon-button" data-action="prev" aria-label="Previous page" ${page === 1 ? 'disabled' : ''}>${icon('chevronLeft', 15)}</button>
        <span aria-live="polite">Page ${page} of ${totalPages}</span>
        <button class="icon-button" data-action="next" aria-label="Next page" ${page === totalPages ? 'disabled' : ''}>${icon('chevronRight', 15)}</button>
      </div>` : ''}
    </div>`;
  const box = target.querySelector('.table-scroll');
  [box.scrollLeft, box.scrollTop] = kept;
  if (focus) box.querySelector(focus.sort ? `[data-sort="${CSS.escape(focus.sort)}"]` : focus.stageRow ? `[data-stage-row="${focus.stageRow}"]` : `[data-status-row="${focus.statusRow}"][data-status-column="${CSS.escape(focus.statusColumn)}"]`)?.focus({ preventScroll: true });
  if (manager) updateSelection(visible);
}

function updateSelection(visible = matchedRows().slice((page - 1) * perPage, page * perPage)) {
  const checkbox = document.querySelector('#select-all');
  checkbox.checked = visible.length > 0 && visible.every(row => selected.has(row.id));
  checkbox.indeterminate = visible.some(row => selected.has(row.id)) && !checkbox.checked;
  const bulkDelete = document.querySelector('#bulk-delete');
  bulkDelete.hidden = selected.size === 0;
  bulkDelete.querySelector('span').textContent = `Delete ${selected.size} ${selected.size === 1 ? 'lead' : 'leads'}`;
}

function rowCell(row, column, index) {
  const value = row.values[column.id];
  if (!value && column.type !== 'status') return '<td class="missing-value">—</td>';
  if (column.type === 'status') {
    const name = row.values[project.columns[0].id] || 'lead';
    return `<td><select class="inline-status" ${canEditCell(row.id, column.id) && !statusSavePending ? '' : 'disabled'} aria-label="${escape(column.name)} for ${escape(name)}" data-status-row="${row.id}" data-status-column="${column.id}">${value ? '' : '<option value="" selected>Choose</option>'}${statusChoices(value).map(status => `<option value="${status}" ${status === value ? 'selected' : ''}>${status}</option>`).join('')}</select></td>`;
  }
  if (column.type === 'date') {
    return `<td class="date-cell" title="${escape(value)}">${escape(showDate(value))}</td>`;
  }
  if (index === 0 && column.type === 'text') {
    const initials = value.split(/\s+/).slice(0, 2).map(word => [...word][0]).join('').toUpperCase();
    const hue = [...value].reduce((sum, letter) => sum + letter.codePointAt(0), 0) % 5;
    return `<td class="name-cell" title="${escape(value)}"><div><span aria-hidden="true" class="avatar avatar-${hue}">${escape(initials)}</span><span><strong>${escape(value)}</strong>${row.source ? `<small class="record-source" title="${escape(row.source.filename)}">${escape(row.source.filename)} · ${row.source.page ? `p. ${row.source.page} · ` : ''}row ${row.source.row}</small>` : ''}</span></div></td>`;
  }
  return `<td title="${escape(value)}">${escape(value)}</td>`;
}

const emptyProject = () => `<div class="page-heading"><h1>Projects</h1></div>
    <section class="access-card empty-workspace">
      <span class="stat-icon aqua">${icon('folder', 22)}</span>
      <h2>Create your first project</h2>
      <p>A project holds your leads, your tasks and your team.</p>
      <button class="button primary" data-action="create">${icon('plus', 18)} New project</button>
    </section>`;

// One entry for each page: what shows at the top, and what fills the page.
const pages = {
  home: { top: () => pageHeading(project.name, `Project ID: ${project.code}`, addButtons()), mount: async region => { await mountHome(region, ctx); return () => mountHome(region, ctx); } },
  leads: { top: () => pageHeading('Leads', '', tab === 'add' || tab === 'file' ? '' : addButtons()) + pageTabs(), mount: (region, options) => tab === 'board' ? mountBoard(region, ctx, options) : tab === 'suggestions' ? workflows.mountSuggestions(region) : tab === 'add' ? mountPaste(region, ctx, options.text) : tab === 'file' ? import('/import-ui.js').then(module => module.mountImport(region, ctx)) : mountTable(region) },
  tasks: { top: () => pageHeading('Tasks'), mount: async (region, options) => (await import('/task-ui.js')).mountTasks(region, ctx, options) },
  team: { top: () => pageHeading('Team', 'Who is in this project and what they can do.'), mount: region => mountTeam(region, ctx) },
  settings: { top: () => pageHeading('Settings') + pageTabs(), mount: region => tab === 'history' ? mountHistory(region, ctx) : tab === 'access' ? mountLimits(region) : mountSettings(region, ctx) },
};

async function mountTable(region) {
  region.innerHTML = table();
  const refresh = async () => {
    const next = await loadLeads(ctx);
    if (!region.isConnected || next.projectId !== project?.id) return;
    leadInfo = next;
    paintStatusFilter(); renderRows();
  };
  paintStatusFilter(); renderRows(); paintEditingPermission();
  await refresh();
  return refresh;
}

async function mountPage(options = {}) {
  const region = document.querySelector('#page-region'), current = region;
  pageRefresh = null;
  if (!region) return;
  try {
    const refresh = await pages[section].mount(region, options);
    if (current.isConnected && typeof refresh === 'function') pageRefresh = refresh;
    paintSignals();
  } catch (error) {
    if (!region.isConnected) return;
    region.innerHTML = `<div class="home-panel"><p class="form-error" role="alert">${escape(error.message)}</p><button type="button" class="button secondary" data-action="retry-page">Try again</button></div>`;
  }
}

function renderWorkspace(options = {}) {
  if (project) openView(section, tab);
  app.innerHTML = `<div class="shell">${sidebar()}<button class="nav-scrim" data-action="close-nav" aria-label="Close menu" hidden></button>
    <div class="main-area">${topbar()}<main class="content" id="main-content">${project ? pages[section].top() + '<div id="page-region" class="page-region"><p class="loading">Loading…</p></div>' : emptyProject()}</main></div>
  </div>`;
  if (project) mountPage(options);
  ensureWorkspacePresence();
}

// Moves to a page. The address changes too, so Back and saved links work.
function go(next, options = {}) {
  openView(next, options.tab);
  if (section === 'leads' && !tab) {
    if (options.status) { resetTable(); statusFilter = options.status; }
    if (options.last) { resetTable(); page = Math.ceil(project.rows.length / perPage) || 1; }
  }
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('workspace', project.id);
  url.searchParams.set('view', section);
  if (tab) url.searchParams.set('tab', tab);
  if (options.member) url.searchParams.set('member', options.member);
  if (url.href !== location.href) history.pushState(null, '', url);
  renderWorkspace(options);
  window.scrollTo(0, 0);
}
window.addEventListener('popstate', () => {
  const params = new URLSearchParams(location.search);
  if (!project || params.get('workspace') !== project.id) { location.reload(); return; }
  if (dialog.open) dialog.close();
  openView(params.get('view') || 'home', params.get('tab'));
  renderWorkspace();
});

function canEditRows() { return Boolean(project && (role() === 'custom' ? project.canEdit === true : addsLeads())); }
function canEditRow(rowId) { return canEditRows() && (role() !== 'custom' || !Array.isArray(project.editableRowIds) || project.editableRowIds.includes(rowId)); }
function canEditCell(rowId, columnId) { return canEditRow(rowId) && (role() !== 'custom' || !Array.isArray(project.editableColumnIds) || project.editableColumnIds.includes(columnId)); }

function paintEditingPermission() {
  const allowed = canEditRows();
  const banner = document.querySelector('#workspace-readonly');
  if (banner) {
    banner.hidden = allowed && role() !== 'custom';
    banner.innerHTML = icon('lock', 15) + (allowed ? ' You can change some of these leads. The owner chose which ones.' : ' You can look but not change leads. Ask the owner to make you a Member.');
  }
  document.querySelectorAll('.row-edit').forEach(control => { control.disabled = !canEditRow(control.dataset.rowEdit); });
  document.querySelectorAll('.inline-status').forEach(control => { control.disabled = !canEditCell(control.dataset.statusRow, control.dataset.statusColumn) || statusSavePending; });
  if (dialog.open && dialog.dataset.kind === 'client-record') {
    const submitButton = dialog.querySelector('[type="submit"]');
    const rowAllowed = canEditRow(dialog.dataset.rowId);
    if (submitButton) submitButton.disabled = !rowAllowed || submitButton.getAttribute('aria-busy') === 'true';
    dialog.querySelectorAll('[data-edit-column]').forEach(control => { control.disabled = !canEditCell(dialog.dataset.rowId, control.dataset.editColumn); });
    const message = dialog.querySelector('.dialog-status');
    if (message) { message.hidden = rowAllowed;message.textContent = 'You can no longer change this lead. Nothing was saved.'; }
  }
}

// The parts of the page that update by themselves: who is online, unread updates and waiting suggestions.
function paintSignals() {
  const data = presenceTracker?.snapshot, fresh = data && Date.now() - presenceTracker.checkedAt < 75_000;
  const online = document.querySelector('.workspace-activity');
  if (online) {
    online.classList.toggle('is-live', Boolean(fresh && data.live));
    online.querySelector('.activity-live').textContent = fresh ? `${Math.max(1, data.live)} online` : presenceTracker?.failed ? 'Offline' : '…';
  }
  const count = document.querySelector('.bell-count');
  if (count) {
    count.hidden = !data?.unread; count.textContent = data?.unread > 9 ? '9+' : data?.unread || '';
    document.querySelector('.bell').setAttribute('aria-label', data?.unread ? `${data.unread} new ${data.unread === 1 ? 'update' : 'updates'}` : 'Updates');
  }
  const pending = data?.pending || 0, suggestions = document.querySelector('[data-tab-open="suggestions"]');
  if (suggestions && manages()) { suggestions.hidden = !pending && tab !== 'suggestions'; suggestions.textContent = 'Suggestions' + (pending ? ` (${pending})` : ''); }
  const notice = document.querySelector('#home-pending');
  if (notice) notice.innerHTML = pending ? `<p class="notice-line">${icon('review', 17)} ${pending} suggested ${pending === 1 ? 'change is' : 'changes are'} waiting for you. <button type="button" class="link-button" data-go="leads" data-tab="suggestions">Review</button></p>` : '';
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
    if (isMediator && project.viewFingerprint !== data.viewFingerprint) { await reload(); if (project?.id !== tracker.id) return; if (dialog.open) dialog.close(); renderWorkspace(); }
    for (const key of ['canEdit', 'editableColumnIds', 'editableRowIds', 'reviewColumnIds', 'canManagePipeline']) project[key] = data[key];
    paintEditingPermission(); paintSignals();
    await showTeamChanges(tracker, data);
  } catch (error) {
    if (tracker !== presenceTracker) return;
    tracker.failed = true;tracker.snapshot = null;paintSignals();
    if (error.status === 404) {
      stopWorkspacePresence();project = null;projects = [];sharePasswords.clear();
      if (dialog.open) dialog.close();
      app.innerHTML = `<main class="error-page">${brand()}<h1>You no longer have access</h1><p>You were removed from this project, or it was deleted.</p><a class="button primary" href="/workspaces">All projects</a></main>`;
    }
  } finally { tracker.busy = false; }
}

// Shows what teammates changed, but never while someone is typing or has a window open.
async function showTeamChanges(tracker, data) {
  const seen = tracker.seen;
  const changed = seen && { leads: seen.leads !== data.leadsVersion, tasks: seen.tasks !== data.tasksVersion };
  const typing = dialog.open || document.activeElement?.closest?.('#page-region input, #page-region textarea, #page-region select');
  if (seen && typing) return;
  tracker.seen = { leads: data.leadsVersion, tasks: data.tasksVersion };
  if (!changed || !changed.leads && !changed.tasks) return;
  if (changed.leads) await reload();
  if (project?.id !== tracker.id || !pageRefresh) return;
  if (section === 'home' || section === 'leads' && changed.leads || section === 'tasks' && changed.tasks) await pageRefresh();
  paintSignals();
}

function ensureWorkspacePresence() {
  if (!project || !(isMediator || isDeveloper)) return;
  if (presenceTracker?.id !== project.id) {
    stopWorkspacePresence();
    const tracker = { id: project.id, tabId: crypto.randomUUID(), sequence: 0, busy: false, snapshot: null, checkedAt: 0 };
    presenceTracker = tracker;lastWorkspaceInput = Date.now();
    tracker.timer = setInterval(() => { paintSignals();pollWorkspaceActivity(tracker); }, 30_000);
    pollWorkspaceActivity(tracker);
  }
  paintSignals();paintEditingPermission();
}

for (const event of ['pointerdown', 'keydown', 'input', 'scroll']) document.addEventListener(event, () => { lastWorkspaceInput = Date.now(); }, { passive: true, capture: true });
document.addEventListener('visibilitychange', () => {
  if (!presenceTracker) return;
  if (document.hidden) { sendWorkspaceAway(presenceTracker);return; }
  lastWorkspaceInput = Date.now();pollWorkspaceActivity(presenceTracker);
});
window.addEventListener('online', () => { if (presenceTracker) pollWorkspaceActivity(presenceTracker); });
window.addEventListener('offline', () => { if (presenceTracker) { presenceTracker.snapshot = null;presenceTracker.failed = true;paintSignals(); } });

function mountLimits(region) {
  region.innerHTML = `<section class="control-page"><p class="field-hint">Most teams do not need this page. Roles on the Team page are enough. Use limits only when someone may see or change just some leads or columns.</p><div id="control-content" aria-live="polite"><p class="control-loading">Loading…</p></div></section>`;
  return loadControl(project.id);
}

async function loadControl(projectId) {
  const request = {};
  controlState = { request, projectId, drafts: new Map(), busy: false };
  try {
    const data = await api('workspaces/' + projectId + '/control');
    if (controlState?.request !== request || project?.id !== projectId || tab !== 'access') return;
    controlState.data = data;
    if (!data.people.length) {
      document.querySelector('#control-content').innerHTML = `<div class="control-empty">${icon('users', 28)}<h2>Nobody has joined yet</h2><p>Invite people first. Then you can set limits for one person here.</p><button class="button primary" data-section="team">${icon('users', 16)} Open Team</button></div>`;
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
  region.innerHTML = `<div class="control-layout"><aside class="control-members" aria-label="Choose a person"><h2>People <span>${data.people.length}</span></h2>${data.people.map(member => `<button type="button" class="control-member ${member.id === memberId ? 'selected' : ''}" data-control-member="${member.id}" aria-pressed="${member.id === memberId}"><strong>${escape(member.name)}</strong><small>${escape(member.email)}</small><span>${roleNames[member.role]}${state.drafts.get(member.id)?.dirty ? ' · Unsaved' : ''}</span></button>`).join('')}</aside>
    <form id="control-form" class="control-editor"><div class="control-editor-heading"><div><h2>${escape(person.name)}</h2><p>${escape(person.email)}</p></div><span class="control-state" id="control-state">${draft.dirty ? 'Not saved yet' : person.role === 'custom' ? 'Has limits' : `${roleNames[person.role]}, no limits`}</span></div>${person.role === 'custom' ? '' : `<p class="notice-line">Saving here replaces the ${roleNames[person.role]} role with these limits. To remove limits later, choose a role on the Team page.</p>`}
      <label class="control-enable"><input type="checkbox" name="enabled" ${draft.enabled ? 'checked' : ''}><span><strong>Can change leads</strong><small>Turn this off and the person can only look.</small></span></label>
      <fieldset class="control-fieldset"><legend>Columns they can change</legend><p>New columns stay locked until you choose them here.</p><div class="control-selection-tools"><span id="control-column-count"></span><button type="button" data-control-select="columns-all">Select all</button><button type="button" data-control-select="columns-none">Clear</button></div><div class="control-columns">${data.columns.map(column => `<label class="control-check"><input type="checkbox" name="columnIds" value="${column.id}" ${draft.columnIds.has(column.id) ? 'checked' : ''}><span><strong>${escape(column.name)}</strong><small>${escape(types[column.type] || column.type)}</small></span></label>`).join('')}</div></fieldset>
      <fieldset class="control-fieldset"><legend>Leads they can change</legend><div class="control-row-modes"><label><input type="radio" name="rowMode" value="all" ${draft.rowMode === 'all' ? 'checked' : ''}> All leads, also new ones</label><label><input type="radio" name="rowMode" value="selected" ${draft.rowMode === 'selected' ? 'checked' : ''}> Only the leads I choose</label></div><div id="control-row-picker" ${draft.rowMode === 'all' ? 'hidden' : ''}><label class="search control-row-search">${icon('search', 16)}<input type="search" id="control-row-search" placeholder="Find a lead" aria-label="Find a lead"></label><div class="control-selection-tools"><span id="control-row-count"></span><button type="button" data-control-select="rows-all">Select all</button><button type="button" data-control-select="rows-none">Clear</button></div><div class="control-rows" tabindex="0" role="group" aria-label="Leads they can change">${data.rows.map(row => `<label class="control-check" data-control-row-label><input type="checkbox" name="rowIds" value="${row.id}" ${draft.rowIds.has(row.id) ? 'checked' : ''}><span><small>ROW ${row.index}</small><strong>${escape(row.label)}</strong></span></label>`).join('') || '<p class="field-hint">No leads yet. Add leads first.</p>'}</div><p id="control-row-no-match" class="field-hint" hidden>No leads match.</p></div></fieldset>
      <div class="control-save"><div><p id="control-summary"></p><p id="control-feedback" role="status" hidden></p></div><button class="button primary" type="submit">${icon('shield', 16)} Save limits</button></div>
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
  document.querySelector('#control-column-count').textContent = `${draft.columnIds.size} of ${state.data.columns.length} columns chosen`;
  document.querySelector('#control-row-count').textContent = `${draft.rowIds.size} of ${state.data.rows.length} leads chosen`;
  document.querySelector('#control-row-picker').hidden = draft.rowMode === 'all';
  if (draft.dirty) document.querySelector('#control-state').textContent = 'Not saved yet';
  document.querySelector('#control-summary').textContent = draft.enabled ? `Can change ${draft.columnIds.size} ${draft.columnIds.size === 1 ? 'column' : 'columns'} in ${draft.rowMode === 'all' ? 'all leads' : draft.rowIds.size + (draft.rowIds.size === 1 ? ' lead' : ' leads')} they can see.` : 'Can look only.';
}

async function saveControl(form, state, draft) {
  if (state.busy) return;
  const feedback = form.querySelector('#control-feedback');feedback.hidden = true;
  if (draft.enabled && (!draft.columnIds.size || draft.rowMode === 'selected' && !draft.rowIds.size)) { feedback.textContent = 'Choose at least one column and one lead they can change.';feedback.hidden = false;return; }
  state.busy = true;
  const extra = workflows.controlValues(form);
  const controls = [...document.querySelectorAll('#control-content button, #control-content input, #control-content select')];controls.forEach(input => { input.disabled = true; });
  try {
    const saved = await api('workspaces/' + state.projectId + '/control/' + draft.id, 'PUT', { ...extra, enabled: draft.enabled, columnIds: [...draft.columnIds], rowMode: draft.rowMode, rowIds: draft.rowMode === 'all' ? [] : [...draft.rowIds], expectedRevision: draft.revision, schemaVersion: state.data.schemaVersion, rowsVersion: state.data.rowsVersion });
    if (controlState !== state || tab !== 'access') return;
    state.data.people = state.data.people.map(person => person.id === saved.id ? saved : person);
    state.drafts.delete(saved.id);state.busy = false;renderControlMember(saved.id);
    const message = document.querySelector('#control-feedback');message.textContent = 'Limits saved.';message.hidden = false;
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
      ${brand()}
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
        <p class="landing-description">See what your team is doing, share your leads and help each other. Simple enough for everyone.</p>
        <div class="landing-actions">
          <a href="/workspaces" class="button primary large-button">Get started ${icon('external', 18)}</a>
          <p class="entry-flow-note">Sign in with Google. Then create a project or join one.</p>
        </div>
        <p class="privacy-note">${icon('lock', 14)} Only your team can see your leads and tasks.</p>
      </div>
      ${workflowShowcase()}
    </section>
    <section class="landing-features" id="how-it-works" aria-label="How WorkManaGVi works">
      <article><span class="feature-icon">${icon('table', 21)}</span><div><h2>PASTE YOUR LEADS</h2><p>Copy rows from Excel and paste them in. Check them once and your whole team can work on them.</p></div></article>
      <article><span class="feature-icon">${icon('lock', 21)}</span><div><h2>WORK AS A TEAM</h2><p>Everyone sees the tasks, adds comments and can ask for help. You choose who can view, edit or manage.</p></div></article>
      <article><span class="feature-icon">${icon('circleCheck', 21)}</span><div><h2>NEVER LOSE A LEAD</h2><p>One status, one person and one next step for each lead, from New to Won.</p></div></article>
    </section>
    <footer class="landing-footer"><span>WorkManaGVi. Your work, in flow.</span><button class="intro-replay" type="button" data-action="replay-intro">Watch introduction ${icon('external', 13)}</button><a href="/workspaces">Your projects ${icon('external', 14)}</a></footer>
  </main>`;
  mountWorkflowShowcase(document.querySelector('.workflow-showcase'));
  mountFeatureStrip(document.querySelector('.feature-strip'));
}

function authStory() {
  return `<section class="auth-story" aria-labelledby="auth-story-title">
    <span class="eyebrow">A SHARED WAY FORWARD</span>
    <h2 id="auth-story-title">EVERY DETAIL.<br><span>A SHARED VIEW.</span></h2>
    <p>Your tasks and leads in one place, where the whole team can see them.</p>
    <div class="auth-flow"><span>${icon('folder', 18)} Create a project</span><i></i><span>${icon('users', 18)} Share the details</span><i></i><span>${icon('circleCheck', 18)} Work together</span></div>
    <div class="auth-assurance">${icon('lock', 17)}<p>One Google account for all your projects.</p></div>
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
    <div class="signin-header">${brand()}<div class="header-actions">${themeSwitch()}<a class="button secondary home-link" href="/" aria-label="Home">${icon('arrowLeft', 16)} <span>Home</span></a></div></div>
    <div class="auth-layout">${authStory()}<div class="signin-card google-entry-card">
      <span class="auth-role-label">${icon('shield', 16)} SIGN IN</span>
      <h1>Sign in to WorkManaGVi</h1>
      <p>Use your Google account. You do not need a new password.</p>
      ${message ? `<p class="entry-message" role="status">${escape(message)}</p>` : ''}
      <div class="identity-options"><button class="button secondary identity-google" type="button" data-action="identity-google" data-mode="login" ${identityEnabled ? '' : 'disabled'}>${googleMark()} Continue with Google</button></div>
      <p id="identity-feedback" class="entry-message" role="status" hidden></p>
      ${identityEnabled ? '' : '<p class="entry-message" role="alert">Google sign-in is currently unavailable. Please refresh and try again.</p>'}
      <ol class="entry-steps" aria-label="Getting started"><li><span>1</span> Sign in with Google</li><li><span>2</span> Create a project or join one</li><li><span>3</span> Paste your leads and add tasks</li></ol>
      <p class="account-access-note">Did you use a username before? Sign in with Google first, then you can get your old projects back.</p>
    </div></div>
  </main>`;
}

async function renderAccountWorkspaces() {
  const [account, data] = await Promise.all([api('account/session'), api('account/workspaces')]);
  if (!account.googleAuthenticated) return renderAccountLogin(false, 'Continue with Google to open your projects.');
  workspaceCards = data.workspaces;
  const name = account.identities.find(identity => identity.display_name)?.display_name || account.identities.find(identity => identity.email)?.email || account.identities.find(identity => identity.phone)?.phone || account.username;
  app.innerHTML = `<main class="workspace-hub" id="main-content">
    <header class="hub-header">${brand()}<div class="header-actions">${themeSwitch()}<button class="button secondary top-action" data-action="account-sign-out" aria-label="Sign out">${icon('logout', 16)} <span class="sign-out-label">Sign out</span></button></div></header>
    <section class="hub-intro"><div><h1>Your projects</h1><p class="hub-greeting">Signed in as ${escape(name)}</p></div>${data.workspaces.length ? `<div class="heading-actions"><a class="button primary" id="new-project" href="/developer?create=1">${icon('plus', 17)} New project</a><button class="button secondary" data-action="join-workspace">${icon('link', 17)} Join a project</button></div>` : ''}</section>
    <div id="hub-invitation"></div>
    ${data.workspaces.length ? '' : `<section class="role-section" aria-label="Get started"><div class="role-choices">
      <article class="role-choice"><span class="role-symbol">${icon('plus', 23)}</span><h2>Create a project</h2><p>Paste your leads, add tasks and invite your team.</p><a class="button primary" id="new-project" href="/developer?create=1">Create a project ${icon('chevronRight', 15)}</a></article>
      <article class="role-choice"><span class="role-symbol mediator">${icon('users', 23)}</span><h2>Join a project</h2><p>Use the project ID and password your team gave you.</p><button class="button secondary" data-action="join-workspace">Join a project ${icon('chevronRight', 15)}</button></article>
    </div></section>`}
    ${data.workspaces.length > 6 ? `<div class="hub-filterbar"><label class="search hub-search">${icon('search', 16)}<input type="search" id="workspace-search" placeholder="Search projects" aria-label="Search projects"></label></div>` : ''}
    <section id="workspace-cards" class="workspace-cards" aria-label="Your projects"></section>
    <section class="hub-account"><div><h2>How you sign in</h2><p>Your projects stay with this account.</p></div><div class="hub-account-methods">${connectedMethods(account.identities)}${identityButtons(true, '', account.identities)}<p id="identity-feedback" class="identity-feedback" role="status" hidden></p></div></section>
    <section class="hub-recovery"><div><h2>Did you have an older account?</h2><p>Get its projects back with your old username and password.</p></div><button class="button secondary" data-action="recover-workspaces">Get old projects</button></section>
  </main>`;
  const paint = () => {
    const text = document.querySelector('#workspace-search')?.value.trim().toLowerCase() || '';
    const visible = data.workspaces.filter(item => (item.name + ' ' + item.code).toLowerCase().includes(text));
    document.querySelector('#workspace-cards').innerHTML = visible.map(workspaceCard).join('') || (text ? '<p class="panel-empty">No projects match.</p>' : '');
  };
  document.querySelector('#workspace-search')?.addEventListener('input', paint);
  const invitation = new URLSearchParams(location.search).get('join');
  paint();
  workflows.invitation();
  if (invitation && /^[A-Za-z0-9-]{3,32}$/.test(invitation) && !dialog.open) {
    const joined = data.workspaces.find(item => item.code === invitation.toUpperCase());
    if (joined) location.replace(`/${joined.role}?workspace=${encodeURIComponent(joined.id)}`);
    else joinWorkspace();
  }
  return account;
}

function workspaceCard(item) {
  const url = `/${item.role}?workspace=${encodeURIComponent(item.id)}`;
  const id = `workspace-menu-${item.id}`;
  const owner = item.role === 'developer';
  return `<article class="workspace-card">
    <div class="workspace-card-top"><span class="workspace-card-icon">${icon('folder', 21)}</span><span class="workspace-role ${item.role}">${roleNames[item.access] || 'Viewer'}</span>
      <div class="workspace-card-actions"><button class="icon-button workspace-menu-toggle" type="button" data-action="workspace-menu" aria-label="Actions for ${escape(item.name)}" aria-haspopup="menu" aria-expanded="false" aria-controls="${id}">${icon('more', 20)}</button>
        <div class="workspace-menu" id="${id}" role="menu" aria-label="Actions for ${escape(item.name)}" hidden>
          ${owner ? `<a role="menuitem" tabindex="-1" href="${url}&view=team">${icon('users', 16)} Team</a><button role="menuitem" tabindex="-1" type="button" data-action="rename-workspace" data-workspace-id="${item.id}">${icon('pencil', 16)} Rename</button><button role="menuitem" tabindex="-1" class="workspace-menu-danger" type="button" data-action="delete-workspace" data-workspace-id="${item.id}">${icon('trash', 16)} Delete project</button>` : `<button role="menuitem" tabindex="-1" class="workspace-menu-danger" type="button" data-action="leave-workspace" data-workspace-id="${item.id}">${icon('logout', 16)} Leave project</button>`}
        </div>
      </div>
    </div><p class="eyebrow">${escape(item.code)}</p><h2><a class="workspace-card-link" href="${url}">${escape(item.name)}</a></h2>
    <div class="workspace-card-bottom"><span>${item.recordCount} ${item.recordCount === 1 ? 'lead' : 'leads'}</span><span>Open ${icon('chevronRight', 15)}</span></div>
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
  openDialog('Rename project', 'Everyone in the project sees the new name. The project ID stays the same.', `
    <label class="field" for="workspace-name">Project name</label><input class="input" id="workspace-name" name="name" required maxlength="80" value="${escape(item.name)}" autofocus>`, 'Save changes', async form => {
      await api('account/projects/' + item.id, 'PATCH', { name: new FormData(form).get('name'), expectedName: item.name });
      dialog.close();await renderAccountWorkspaces();
      document.querySelector(`[aria-controls="workspace-menu-${item.id}"]`)?.focus();
      notify('Project renamed.');
    });
}

function deleteWorkspace(button) {
  const item = workspaceCards.find(item => item.id === button.dataset.workspaceId);
  if (!item) return;
  closeWorkspaceMenus(true);
  openDialog('Delete project?', `This deletes “${item.name}” with its ${item.recordCount} leads and all its tasks, for everyone. You cannot undo this.`, `
    <p class="field-hint">Type <strong>${escape(item.code)}</strong> to confirm.</p><label class="field" for="delete-workspace-code">Project ID</label><input class="input" id="delete-workspace-code" name="confirmationCode" required autocomplete="off" spellcheck="false" autofocus>`, 'Delete project', async form => {
      const confirmationCode = new FormData(form).get('confirmationCode');
      if (confirmationCode !== item.code) throw new Error('Enter the project ID exactly as shown to confirm.');
      await api('account/projects/' + item.id, 'DELETE', { confirmationCode });
      if (localStorage.getItem('relay-project') === item.id) localStorage.removeItem('relay-project');
      sharePasswords.delete(item.id);
      dialog.close();await renderAccountWorkspaces();notify('Project deleted.');
      document.querySelector('#new-project')?.focus();
    }, { danger: true });
}

function leaveWorkspace(button) {
  const item = workspaceCards.find(item => item.id === button.dataset.workspaceId);
  if (!item) return;
  closeWorkspaceMenus(true);
  openDialog('Leave project?', `You will no longer see “${item.name}”. Nothing in it is deleted. You can join again with its ID and password.`, '', 'Leave project', async () => {
    await api('account/projects/' + item.id + '/membership', 'DELETE', {});
    dialog.close();await renderAccountWorkspaces();notify('You left the project.');
    document.querySelector('#new-project')?.focus();
  }, { danger: true });
}

document.addEventListener('click', event => {
  if (!event.target.closest('.workspace-card-actions')) closeWorkspaceMenus();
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
  openDialog('Join a project', 'Type the project ID and password your team gave you.', `
    <label class="field" for="join-project">Project ID</label><input class="input" id="join-project" name="code" required maxlength="32" autocapitalize="characters" autocomplete="off" value="${escape(new URLSearchParams(location.search).get('join') || '')}">
    ${inputPassword('Project password', 'current-password')}`, 'Join project', async form => {
      const joined = await api('account/join', 'POST', Object.fromEntries(new FormData(form)));
      location.assign(`/${joined.role || 'mediator'}?workspace=${encodeURIComponent(joined.id)}`);
    });
}

function recoverWorkspaces() {
  openDialog('Get old projects', 'Type the username and password of your older account. Its projects move to this Google account.', `
    <label class="field" for="recover-username">Previous username</label><input class="input" id="recover-username" name="username" required maxlength="32" autocomplete="username" autocapitalize="none">
    ${inputPassword('Previous password', 'current-password')}`, 'Get projects', async form => {
      const result = await api('account/recover', 'POST', Object.fromEntries(new FormData(form)));
      dialog.close();await renderAccountWorkspaces();notify(result.recovered ? 'Your old projects are back.' : 'There are no more projects to get back.');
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
  openDialog('Create a project', '', `
    <label class="field" for="project-name">Project name</label>
    <input id="project-name" class="input" name="name" required maxlength="80" autofocus placeholder="e.g. Website for Sharma Traders">
    <label class="field" for="project-code">Project ID</label>
    <input id="project-code" class="input" name="code" required minlength="3" maxlength="32" pattern="[A-Za-z0-9\\-]+" value="PRJ-${random}">
    ${inputPassword('Project password', 'new-password')}
    <p class="field-hint">Your team joins with this ID and password. Use at least 8 characters.</p>
    <label class="field" for="project-role">People who join can</label>
    <select id="project-role" class="input" name="joinRole"><option value="member">Add and edit leads and tasks (Member)</option><option value="viewer">Only look and comment (Viewer)</option></select>`, 'Create project', async form => {
    const fields = Object.fromEntries(new FormData(form));
    const created = await api('developer/projects', 'POST', fields);
    // A new project starts with tasks on. If this fails, the Tasks page still offers a button.
    await api('workspaces/' + created.id + '/planning/settings', 'PUT', { revision: 0, settings: { enabled: true } }).catch(() => {});
    projects.unshift(created);
    sharePasswords.set(created.id, fields.password);
    resetTable();
    updateProject(created);
    localStorage.setItem('relay-project', created.id);
    dialog.close();
    go('home');
    notify('Project created.');
  });
}

function joinUrl() {
  const url = new URL('/mediator', location.origin);
  url.searchParams.set('project', project.code);
  return url.href;
}

function passwordDialog() {
  openDialog(project.hasPassword ? 'Change project password' : 'Set project password',
    project.hasPassword ? 'Everyone except you is removed and must join again with the new password. Their work stays.' : 'People need this password to join.',
    `${inputPassword('New password', 'new-password')}<p class="field-hint">Use at least 8 characters.</p>`, 'Save password', async form => {
      const password = new FormData(form).get('password');
      updateProject(await api(routeKey() + '/password', 'PUT', { password }));
      sharePasswords.set(project.id, password);
      dialog.close();
      renderWorkspace();
      notify('Project password saved.');
    });
}

function layoutDialog() {
  const original = project;
  const columns = original.columns.map(column => ({ ...column }));
  const form = openDialog('Edit columns', '', `
    <div class="count-fields">
      <div><label class="field" for="column-count">How many columns</label><input class="input" id="column-count" type="number" min="1" max="20" name="columns" required value="${columns.length}"></div>
    </div>
    <div class="layout-heading"><strong>Column name</strong><span>Holds</span></div>
    <div id="column-fields"></div>
    <p class="field-hint">What is in your columns stays. A lower number removes columns from the end.</p>
    <div id="layout-warning" class="layout-warning" hidden><p></p><label><input type="checkbox"> Yes, remove them</label></div>
  `, 'Save columns', async () => {
    const count = Number(form.elements.columns.value);
    const next = await api(routeKey() + '/layout', 'PUT', {
      columns: columns.slice(0, count),
      rowCount: original.rows.length,
      schemaVersion: original.schemaVersion,
      rowsVersion: original.rowsVersion || 0,
    });
    updateProject(next);
    resetTable();
    dialog.close();
    renderWorkspace();
    notify('Columns saved.');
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
    const colsToRemove = Math.max(0, original.columns.length - Number(form.elements.columns.value));
    warning.hidden = colsToRemove === 0;
    confirmation.checked = false;
    confirmation.required = !warning.hidden;
    warning.querySelector('p').textContent = `This removes the last ${colsToRemove === 1 ? 'column' : colsToRemove + ' columns'} and everything in ${colsToRemove === 1 ? 'it' : 'them'}.`;
  }
  form.elements.columns.addEventListener('change', () => { renderFields(); showWarning(); });
  columnParent.addEventListener('input', event => {
    const { nameIndex, typeIndex } = event.target.dataset;
    if (nameIndex !== undefined) columns[nameIndex].name = event.target.value;
    if (typeIndex !== undefined) columns[typeIndex].type = event.target.value;
  });
  renderFields();
}

function recordDialog(row, preset = {}) {
  if (!(row ? canEditRow(row.id) : addsLeads())) { notify('You can look at this lead but not change it.');return; }
  const original = project;
  const fields = original.columns.map(column => {
    const value = preset[column.id] ?? (row?.values[column.id] || (!row && column.type === 'status' ? 'New' : ''));
    const name = 'field-' + column.id;
    const editable = !row || canEditCell(row.id, column.id);
    const attributes = `data-edit-column="${column.id}" ${editable ? '' : 'disabled'}`;
    const label = `<label class="field" for="${name}">${escape(column.name)}${editable ? '' : '<span class="field-locked">Locked</span>'}</label>`;
    if (column.type === 'status') {
      return label + `<select class="input" id="${name}" name="${name}" ${attributes}><option value="">Choose</option>
        ${statusChoices(value).map(status => `<option ${value === status ? 'selected' : ''}>${status}</option>`).join('')}</select>`;
    }
    const type = column.type === 'phone' ? 'tel' : column.type;
    return label + `<input id="${name}" class="input" type="${type}" name="${name}" maxlength="500" value="${escape(value)}" ${attributes}>`;
  }).join('');
  const custom = role() === 'custom';
  openDialog(row ? 'Edit lead' : 'Add a lead', '', fields + (custom ? `<fieldset class="control-fieldset"><legend>For the owner</legend><label class="control-check"><input type="checkbox" name="suggest"> Ask the owner to approve this change</label><p class="field-hint">Won, Lost and some columns always need approval.</p><label class="field" for="edit-reason">Reason (needed for approval)</label><textarea id="edit-reason" class="input" name="reason" maxlength="1000"></textarea><label class="field" for="edit-evidence">Link (optional)</label><input id="edit-evidence" class="input" name="evidence" type="url"></fieldset>` : ''), row ? 'Save' : 'Add lead', async form => {
    const values = Object.fromEntries(original.columns.filter(column => !row || canEditCell(row.id, column.id)).map(column => [column.id, form.elements['field-' + column.id].value]));
    if (!original.columns.some(column => column.type !== 'status' && ({ ...row?.values, ...values })[column.id]?.trim())) throw new Error('Fill in at least one box.');
    const next = await api(routeKey() + '/rows' + (row ? '/' + row.id : ''), row ? 'PATCH' : 'POST', {
      schemaVersion: original.schemaVersion,
      rowVersion: row?.version || 0,
      reason:form.elements.reason?.value, evidence:form.elements.evidence?.value, suggest:form.elements.suggest?.checked||false,
      values,
    });
    updateProject(next);
    dialog.close();
    if (row) await afterLeadChange(); else go('leads', { last: true });
    notify(next.suggestionPending ? 'Sent to the owner for approval.' : row ? 'Lead saved.' : 'Lead added.');
  });
  dialog.dataset.kind = 'client-record';dialog.dataset.rowId = row?.id || '';
}

// Shows a saved change without losing the place in the table.
async function afterLeadChange() {
  if (section !== 'leads' || !pageRefresh) return renderWorkspace();
  if (!tab) { paintStatusFilter(); renderRows(); }
  await pageRefresh();
}

function bulkDelete() {
  const count = selected.size;
  openDialog(count === 1 ? 'Delete this lead?' : `Delete ${count} leads?`, 'You cannot undo this.', '', 'Delete', async () => {
    updateProject(await api(routeKey() + '/rows', 'PUT', { ids: [...selected], schemaVersion: project.schemaVersion }));
    selected.clear();
    dialog.close();
    await afterLeadChange();
    notify(count === 1 ? 'Lead deleted.' : count + ' leads deleted.');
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
  paste: () => go('leads', { tab: 'add' }),
  'open-updates': () => go('tasks', { updates: true }),
  'retry-page': () => mountPage(),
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
  password: () => passwordDialog(),
  layout: layoutDialog,
  add: () => recordDialog(),
  'bulk-delete': bulkDelete,
  'close-dialog': () => dialog.close(),
  'open-nav': () => setNavigation(true),
  'close-nav': () => setNavigation(false),
  prev: () => { page -= 1; renderRows(); document.querySelector('[data-action="prev"]:not(:disabled), [data-action="next"]:not(:disabled)')?.focus(); },
  next: () => { page += 1; renderRows(); document.querySelector('[data-action="next"]:not(:disabled), [data-action="prev"]:not(:disabled)')?.focus(); },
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
  if (button.dataset.section) return go(button.dataset.section);
  if (button.dataset.tabOpen !== undefined) return go(section, { tab: button.dataset.tabOpen });
  if (button.dataset.sort) {
    sort = sort?.id !== button.dataset.sort ? { id: button.dataset.sort, direction: 1 } : sort.direction > 0 ? { ...sort, direction: -1 } : null;
    page = 1; renderRows(); return;
  }
  if (button.dataset.openLead && leadInfo && document.querySelector('#table-body')) return openLead(ctx, leadInfo, info(button.dataset.openLead), afterLeadChange);
  if (button.dataset.takeLead) return changeLead(button, button.dataset.takeLead, { assignee: leadInfo.me });
  if (button.dataset.project && button.dataset.project !== project?.id) {
    project = projects.find(item => item.id === button.dataset.project);
    localStorage.setItem('relay-project', project.id);
    resetTable();
    go('home');
  }
  if (button.dataset.rowEdit) recordDialog(project.rows.find(row => row.id === button.dataset.rowEdit));
});

async function changeLead(control, rowId, changes) {
  control.disabled = true;
  try { await saveLead(ctx, info(rowId), changes); } catch (error) { notify(error.message); }
  await afterLeadChange();
}

// Copy rows in Excel, open Leads, press Ctrl + V: no need to find a button first.
document.addEventListener('paste', event => {
  if (section !== 'leads' || !project || !addsLeads() || dialog.open || event.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const text = event.clipboardData?.getData('text/plain') || '';
  if (!/[\t\n]/.test(text.trim())) return;
  event.preventDefault();
  go('leads', { tab: 'add', text });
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
    const custom = role() === 'custom', first = input.dataset.statusColumn === firstStatusColumn()?.id;
    if (custom && (project.reviewColumnIds?.includes(input.dataset.statusColumn) || first && closingStatuses.includes(input.value))) { const chosen = input.value; input.value = row.values[input.dataset.statusColumn] || ''; recordDialog(row, { [input.dataset.statusColumn]: chosen }); return; }
    statusSavePending = true;
    document.querySelectorAll('.inline-status').forEach(select => { select.disabled = true; });
    try {
      updateProject(await api(routeKey() + '/rows/' + row.id, 'PATCH', { schemaVersion: project.schemaVersion, rowVersion: row.version || 0, values: { ...row.values, [input.dataset.statusColumn]: input.value } }));
      notify('Status saved.');
    } catch (error) { notify(error.message); if (error.status === 409) await reload().catch(() => {}); }
    finally { statusSavePending = false; }
    await afterLeadChange();
    document.querySelector(`[data-status-row="${row.id}"][data-status-column="${CSS.escape(input.dataset.statusColumn)}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (input.dataset.stageRow) return changeLead(input, input.dataset.stageRow, { stage: input.value });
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
    if (!account.googleAuthenticated) return renderAccountLogin(false, 'Continue with Google to open your projects.');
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
    openView(params.get('edit') === 'table' ? 'leads' : params.get('view') || 'home', params.get('tab'));
    renderWorkspace({ task: params.get('task') });
    if (isDeveloper && params.get('edit') === 'table') layoutDialog();
    if (isDeveloper && params.get('create') === '1') createDialog();
  } catch (error) {
    app.innerHTML = `<main class="error-page">${brand()}<h1>This page did not load</h1><p>${escape(error.message)}</p><a class="button primary" href="">Try again</a></main>`;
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

const ctx = {
  api, escape, icon, openDialog, notify, copy, go, reload, manages, addsLeads, joinUrl, layoutDialog, passwordDialog,
  refreshSignals: () => presenceTracker && pollWorkspaceActivity(presenceTracker),
  project: () => project, close: () => dialog.close(), render: () => renderWorkspace(),
  knowsPassword: () => sharePasswords.has(project.id),
  copyInvite: () => copy(`Join “${project.name}” on WorkManaGVi\n1. Open ${joinUrl()}\n2. Sign in with Google\n3. Project ID: ${project.code}\n4. Password: ${sharePasswords.get(project.id)}`, 'Link and password copied.'),
};
const workflows = createWorkflows(ctx);
boot();
