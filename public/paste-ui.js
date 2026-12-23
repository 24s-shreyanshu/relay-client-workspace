import { dateOrder, firstRowIsHeader, matchColumns, newColumns, pasteLimits, readCell, readPasted } from '/paste-parser.js';

const typeNames = { text: 'Text', email: 'Email', phone: 'Phone', date: 'Date', status: 'Status' };
const shownRows = 50;

// Paste box, then one check screen, then “Add leads”.
export function mountPaste(region, ctx, firstText = '') {
  const { api, escape: e, icon, notify } = ctx, base = `workspaces/${ctx.project().id}/imports/`, manager = ctx.manages();
  let project = ctx.project(), fresh = manager && !project.rows.length;
  // With an empty table the pasted columns become the table. Otherwise rows go into the columns that exist.
  let ownColumns, cells, header, dayFirst, order, targets, added, left, result, ticket = 0, saving = false, timer, batchId;
  const active = () => region.isConnected && ctx.project()?.id === project.id;

  function start(message = '') {
    cells = null; ticket += 1;
    region.innerHTML = `<section class="home-panel paste-start"><h2>Paste rows from Excel</h2><ol class="paste-steps"><li>In Excel or Google Sheets, select your rows and copy them (<kbd>Ctrl</kbd> + <kbd>C</kbd>).</li><li>Click the box below and paste (<kbd>Ctrl</kbd> + <kbd>V</kbd>).</li></ol>
      <label class="visually-hidden" for="paste-box">Paste your rows here</label><textarea id="paste-box" class="input" placeholder="Paste your rows here" spellcheck="false" autofocus></textarea>
      <p class="form-error" role="alert" ${message ? '' : 'hidden'}>${e(message)}</p>
      <p class="field-hint">Up to ${pasteLimits.rows.toLocaleString('en')} rows. You can check everything before it is saved.${manager ? ' <button type="button" class="link-button" data-paste="file">Use a CSV, Excel or PDF file instead</button>' : ''}</p></section>`;
    const box = region.querySelector('#paste-box');
    box.focus({ preventScroll: true });
    // Typing by hand waits for a pause; a paste is read at once.
    box.oninput = event => { clearTimeout(timer); timer = setTimeout(() => read(box.value), event.inputType === 'insertFromPaste' ? 0 : 1200); };
  }

  function read(text) {
    if (!text.trim()) return;
    try { cells = readPasted(text); } catch (error) { return start(error.message); }
    header = cells.length > 1 && firstRowIsHeader(cells, project.columns);
    batchId = crypto.randomUUID();
    left = new Set();
    match();
  }
  const rows = () => header ? cells.slice(1) : cells;
  const headers = () => header ? cells[0] : null;
  function match() {
    ownColumns = fresh && header;
    const body = rows(), taken = ownColumns ? [] : project.columns.map(column => column.name);
    added = newColumns(headers(), body, taken);
    targets = ownColumns ? added.map((_, source) => body.some(row => row[source]) || headers()?.[source] ? 'new' : 'skip') : matchColumns(headers(), body, project.columns, manager);
    order = cells[0].map((_, source) => dateOrder(body.map(row => row[source])));
    dayFirst = !order.includes('month') || order.includes('day');
    paint();
  }
  const typeOf = source => targets[source] === 'new' ? added[source].type : project.columns.find(column => column.id === targets[source])?.type;
  const used = () => targets.map((target, source) => ({ target, source })).filter(item => item.target !== 'skip');

  function payload() {
    const mapping = used().map(({ target, source }) => target === 'new' ? { source, target, name: added[source].name, type: added[source].type } : { source, target });
    const width = cells[0].length;
    // Every lead needs a status to move along the board, so a table without one gets it.
    const needsStatus = ownColumns && width < pasteLimits.columns && mapping.length < pasteLimits.fields && !mapping.some(item => item.type === 'status');
    if (needsStatus) mapping.push({ source: width, target: 'new', name: added.some(column => /^status$/i.test(column.name)) ? 'Lead status' : 'Status', type: 'status' });
    const kept = rows().map((row, index) => ({ row, index })).filter(({ index }) => !left.has(index));
    return {
      index: kept.map(item => item.index),
      body: {
        pasted: true, tableMode: ownColumns ? 'file' : 'append', schemaVersion: project.schemaVersion, rowsVersion: project.rowsVersion || 0, filename: 'Pasted rows', mapping,
        duplicateMode: region.querySelector('#paste-duplicates')?.checked === false ? 'include' : 'skip',
        rows: kept.map(({ row, index }) => ({ sourceRow: index + 1, values: [...row.map((value, source) => readCell(value, typeOf(source), order[source] === 'day' || order[source] !== 'month' && dayFirst).slice(0, 500)), ...(needsStatus ? ['New'] : [])] })),
      },
    };
  }

  function paint() {
    const askDate = used().some(({ source }) => typeOf(source) === 'date' && order[source] === 'either');
    const choices = source => ownColumns
      ? `<option value="new" ${targets[source] === 'new' ? 'selected' : ''}>Keep</option><option value="skip" ${targets[source] === 'skip' ? 'selected' : ''}>Leave out</option>`
      : `<option value="skip" ${targets[source] === 'skip' ? 'selected' : ''}>Leave out</option>${project.columns.map(column => `<option value="${e(column.id)}" ${targets[source] === column.id ? 'selected' : ''}>${e(column.name)}</option>`).join('')}${manager ? `<option value="new" ${targets[source] === 'new' ? 'selected' : ''}>+ New column</option>` : ''}`;
    const skipped = targets.map((target, source) => target === 'skip' && rows().some(row => row[source]) ? headers()?.[source] || 'Column ' + (source + 1) : '').filter(Boolean);
    region.innerHTML = `<section class="home-panel paste-check"><div class="paste-heading"><div><h2>Check your ${rows().length === 1 ? 'row' : rows().length + ' rows'}</h2><p>Fix any cell by clicking it. Nothing is saved yet.</p></div><button type="button" class="button secondary" data-paste="again">Paste again</button></div>
      <div class="paste-options"><label class="control-check"><input type="checkbox" id="paste-header" ${header ? 'checked' : ''} ${cells.length > 1 ? '' : 'disabled'}> First row is the headings</label>
      <label class="control-check"><input type="checkbox" id="paste-duplicates" checked> Leave out repeated leads</label>
      ${askDate ? `<label class="paste-date">Dates are written <select class="input" id="paste-date"><option value="day" ${dayFirst ? 'selected' : ''}>Day / Month / Year</option><option value="month" ${dayFirst ? '' : 'selected'}>Month / Day / Year</option></select></label>` : ''}</div>
      ${skipped.length && !ownColumns ? `<p class="notice-line">Left out: ${e(skipped.join(', '))}. ${manager ? 'Choose “+ New column” above a column to keep it.' : 'Only the owner or an admin can add new columns.'}</p>` : ''}
      <div id="paste-table"></div>
      <div class="paste-save"><div id="paste-result" role="status">Checking…</div><button type="button" class="button primary" id="paste-commit" data-paste="commit" disabled>Add leads</button></div></section>`;
    region.querySelector('#paste-table').innerHTML = `<div class="import-scroll" tabindex="0" role="region" aria-label="Your pasted rows"><table class="import-table paste-table"><thead><tr><th scope="col">Add</th>${cells[0].map((_, source) => `<th scope="col" class="${targets[source] === 'skip' ? 'left-out' : ''}"><strong>${e(headers()?.[source] || (ownColumns || targets[source] === 'new' ? added[source].name : 'Column ' + (source + 1)))}</strong><select class="input" data-target="${source}" aria-label="Where column ${source + 1} goes">${choices(source)}</select>${targets[source] === 'new' ? `<small>${typeNames[added[source].type]}</small>` : ''}</th>`).join('')}</tr></thead><tbody></tbody></table></div><p class="field-hint" id="paste-more"></p>`;
    paintRows([]);
    check();
  }
  // Rows with a problem always show, first, even in a long list.
  function paintRows(problems) {
    const bad = new Map(problems.map(item => [item.index, item.message])), all = rows().map((_, index) => index);
    const list = [...bad.keys(), ...all.filter(index => !bad.has(index))].slice(0, Math.max(shownRows, Math.min(bad.size, 200)));
    region.querySelector('.paste-table tbody').innerHTML = list.map(index => `<tr class="${bad.has(index) ? 'has-problem' : ''} ${left.has(index) ? 'left-out' : ''}"><td><input type="checkbox" data-keep="${index}" ${left.has(index) ? '' : 'checked'} aria-label="Add row ${index + 1}"></td>${rows()[index].map((value, source) => `<td class="${targets[source] === 'skip' ? 'left-out' : ''}"><input data-cell="${index}" data-column="${source}" value="${e(value)}" maxlength="500" aria-label="Row ${index + 1}, column ${source + 1}"></td>`).join('')}</tr>${bad.has(index) ? `<tr class="problem-row"><td></td><td colspan="${cells[0].length}">Row ${index + 1}: ${e(bad.get(index))}</td></tr>` : ''}`).join('');
    region.querySelector('#paste-more').textContent = all.length > list.length ? `Showing ${list.length} of ${all.length} rows. All rows will be added.` : '';
  }

  // A teammate may add leads or change columns while this screen is open. Their work stays; the rows are matched again only if the columns changed.
  async function catchUp(error) {
    if (error.status !== 409) throw error;
    const before = [project.schemaVersion, fresh].join();
    await ctx.reload();
    if (!active()) return false;
    project = ctx.project(); fresh = manager && !project.rows.length;
    if ([project.schemaVersion, fresh].join() !== before) { match(); return false; }
    return true;
  }
  async function check(repaint = true, again = true) {
    const current = ++ticket, commit = region.querySelector('#paste-commit'), status = region.querySelector('#paste-result');
    result = null; commit.disabled = true;
    const request = payload();
    if (!request.body.mapping.length || !request.body.rows.length) { status.textContent = 'Keep at least one column and one row.'; return; }
    status.textContent = 'Checking…';
    try {
      const answer = await api(base + 'preview', 'POST', request.body);
      if (!active() || current !== ticket) return;
      const problems = answer.errors.filter(item => item.row).map(item => ({ index: request.index[item.row - 1], message: item.message })), general = answer.errors.filter(item => !item.row);
      result = { ...answer, body: request.body, problems };
      if (repaint || problems.length || region.querySelector('.problem-row')) {
        const { cell, column } = document.activeElement?.dataset || {}, caret = document.activeElement?.selectionStart;
        paintRows(problems);
        const input = cell !== undefined && region.querySelector(`[data-cell="${cell}"][data-column="${column}"]`);
        if (input) { input.focus(); input.setSelectionRange(caret, caret); }
      }
      const ready = !answer.errors.length && answer.add > 0;
      status.innerHTML = `${general.map(item => `<p class="form-error">${e(item.message)}</p>`).join('')}${problems.length ? `<p class="form-error">${problems.length} ${problems.length === 1 ? 'row needs' : 'rows need'} fixing.</p><button type="button" class="button secondary" data-paste="drop">Leave out ${problems.length === 1 ? 'that row' : 'those rows'}</button>` : ''}${answer.duplicates ? `<p>${answer.duplicates} repeated ${answer.duplicates === 1 ? 'lead' : 'leads'}${request.body.duplicateMode === 'skip' ? ' left out' : ''}.</p>` : ''}${ready || problems.length || general.length ? '' : '<p>No new leads to add.</p>'}`;
      commit.disabled = !ready;
      commit.textContent = answer.add ? `Add ${answer.add} ${answer.add === 1 ? 'lead' : 'leads'}` : 'Add leads';
    } catch (error) {
      if (!active() || current !== ticket) return;
      if (again) try { if (await catchUp(error) && current === ticket) return check(repaint, false); else return; } catch (failure) { error = failure; }
      if (active() && current === ticket) status.innerHTML = `<p class="form-error" role="alert">${e(error.message)}</p>`;
    }
  }
  const later = repaint => { clearTimeout(timer); timer = setTimeout(() => active() && cells && check(repaint), 500); };

  async function save() {
    if (!result || saving) return;
    saving = true;
    const commit = region.querySelector('#paste-commit');
    commit.disabled = true; commit.textContent = 'Adding…';
    try {
      const saved = await api(base + 'commit', 'POST', { ...result.body, previewHash: result.previewHash, batchId });
      await ctx.reload();
      if (!active()) return;
      ctx.go('leads', { last: true });
      notify(`${saved.added} ${saved.added === 1 ? 'lead' : 'leads'} added.`);
    } catch (error) {
      if (!active()) return;
      if (error.status === 409) { batchId = crypto.randomUUID(); notify('Your team changed the table. Your rows were checked again.'); check(); return; }
      region.querySelector('#paste-result').innerHTML = `<p class="form-error" role="alert">${e(error.message)}</p>`;
      commit.disabled = false; commit.textContent = 'Try again';
    }
    finally { saving = false; }
  }

  region.oninput = event => {
    const { cell, column } = event.target.dataset;
    if (cell === undefined || !cells) return;
    rows()[Number(cell)][Number(column)] = event.target.value;
    // Editing can never add a row the person has not seen checked.
    ticket += 1; result = null; region.querySelector('#paste-commit').disabled = true;
    later(false);
  };
  region.onchange = event => {
    const input = event.target;
    if (input.dataset.keep !== undefined) { if (input.checked) left.delete(Number(input.dataset.keep)); else left.add(Number(input.dataset.keep)); input.closest('tr').classList.toggle('left-out', !input.checked); check(false); }
    if (input.dataset.target !== undefined) {
      const source = Number(input.dataset.target);
      // One pasted column for each table column: choosing a taken one frees it from the other.
      if (!['new', 'skip'].includes(input.value)) targets = targets.map(target => target === input.value ? 'skip' : target);
      targets[source] = input.value; paint();
      region.querySelector(`[data-target="${source}"]`)?.focus();
    }
    if (input.id === 'paste-header') { header = input.checked; left.clear(); match(); region.querySelector('#paste-header').focus(); }
    if (input.id === 'paste-duplicates') check(false);
    if (input.id === 'paste-date') { dayFirst = input.value === 'day'; check(); }
  };
  region.onclick = event => {
    const button = event.target.closest('[data-paste]');
    if (!button || saving) return;
    const action = button.dataset.paste;
    if (action === 'again') start();
    if (action === 'commit') save();
    if (action === 'file') { region.oninput = region.onchange = region.onclick = null; ctx.go('leads', { tab: 'file' }); }
    if (action === 'drop') { for (const problem of result?.problems || []) left.add(problem.index); check(); }
  };
  start();
  if (firstText) read(firstText);
}
