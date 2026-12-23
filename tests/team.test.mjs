import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { runtime } from './helpers/runtime.mjs';

const password = 'team-test-password';
async function team(names, joinRole) {
  const env = await runtime(), people = {};
  for (const name of names) {
    people[name] = env.client();
    assert.equal((await people[name]('account/identity', 'POST', { idToken: await env.sign(name) })).status, 200);
  }
  const owner = people[names[0]];
  const project = (await owner('developer/projects', 'POST', { name: 'Team', code: 'TEAM-' + randomUUID().slice(0, 8), password, ...(joinRole && { joinRole }) })).data;
  for (const name of names.slice(1)) assert.equal((await people[name]('account/join', 'POST', { code: project.code, password })).status, 200);
  const db = new DatabaseSync(join(env.dir, 'relay.sqlite')); db.exec('PRAGMA busy_timeout=5000');
  const id = name => db.prepare('SELECT owner FROM account_identities WHERE subject=?').get('scopegivi-test:' + name).owner;
  const root = 'workspaces/' + project.id;
  const setRole = (by, name, role) => people[by](`${root}/roles/${id(name)}`, 'PUT', { role });
  const read = async name => (await people[name]('account/projects/' + project.id)).data.project;
  return { ...people, env, db, id, root, project, setRole, read, close: async () => { db.close(); await env.close(); } };
}

test('Three roles decide who works on leads, and nobody can raise their own role', async () => {
  const t = await team(['olga', 'max', 'vic', 'ada']);
  try {
    const { olga, max, vic, ada, root, project, setRole, read, id } = t;
    const rows = (name, person) => person(`${name === 'olga' ? 'developer' : 'mediator'}/projects/${project.id}/rows`, 'POST', { schemaVersion: 1, values: { client: 'Lead from ' + name } });
    assert.equal((await read('vic')).role, 'viewer', 'joining stays view-only unless the owner chose otherwise');
    assert.equal((await setRole('max', 'max', 'member')).status, 403);
    assert.equal((await setRole('olga', 'max', 'owner')).status, 400);
    assert.equal((await setRole('olga', 'max', 'member')).status, 200);
    assert.equal((await setRole('olga', 'ada', 'admin')).status, 200);
    assert.equal((await setRole('olga', 'olga', 'viewer')).status, 400);

    assert.equal((await rows('vic', vic)).status, 403);
    assert.equal((await rows('max', max)).status, 200);
    assert.equal((await rows('ada', ada)).status, 200);
    let table = await read('max');
    assert.equal(table.rows.length, 2); assert.equal(table.canEdit, true);
    const lead = table.rows[0];
    const edit = (person, values, version = 0) => person(`mediator/projects/${project.id}/rows/${lead.id}`, 'PATCH', { schemaVersion: 1, rowVersion: version, values });
    assert.equal((await edit(vic, { company: 'No' })).status, 403);
    assert.equal((await edit(max, { status: 'Won' })).status, 200, 'members close leads without approval');
    assert.equal((await max(`mediator/projects/${project.id}/rows`, 'PUT', { schemaVersion: 1, ids: [lead.id] })).status, 403);
    assert.equal((await max(`mediator/projects/${project.id}/layout`, 'PUT', { schemaVersion: 1, rowsVersion: 2, columns: table.columns, rowCount: 2 })).status, 403);
    assert.equal((await ada(`mediator/projects/${project.id}/layout`, 'PUT', { schemaVersion: 1, rowsVersion: 2, columns: table.columns, rowCount: 2 })).data.role, 'admin');
    assert.equal((await ada(`mediator/projects/${project.id}/rows`, 'PUT', { schemaVersion: 2, ids: [table.rows[1].id] })).status, 200);

    // An admin manages people, but cannot make admins, touch another admin, or take over the project.
    assert.equal((await setRole('ada', 'vic', 'member')).status, 200);
    assert.equal((await setRole('ada', 'vic', 'admin')).status, 403);
    assert.equal((await setRole('ada', 'ada', 'viewer')).status, 403);
    assert.equal((await setRole('ada', 'olga', 'viewer')).status, 403);
    assert.equal((await ada(root + '/members/' + id('olga'), 'DELETE', {})).status, 400);
    assert.equal((await ada(root + '/invitations', 'POST', { email: 'new@example.invalid', days: 1, role: 'admin' })).status, 403);
    assert.equal((await ada(`mediator/projects/${project.id}/password`, 'PUT', { password: 'taken-over-123' })).status, 403);
    assert.equal((await ada('account/projects/' + project.id, 'DELETE', { confirmationCode: project.code })).status, 403);
    assert.equal((await max(root + '/invitations')).status, 403);
    assert.equal((await max(root + '/sources')).status, 403);

    // Emails stay with the owner and admins.
    const seen = (await vic(root + '/people')).data;
    assert.deepEqual(seen.people.map(p => p.role).sort(), ['admin', 'member', 'member', 'owner']);
    assert.equal(JSON.stringify(seen).includes('@'), false);
    assert.equal((await ada(root + '/people')).data.people.every(p => p.email.includes('@')), true);
    assert.equal(JSON.stringify((await max(root + '/pipeline')).data.people).includes('@'), false);
  } finally { await t.close(); }
});

test('Limits set by hand survive leaving, and choosing limits replaces a role', async () => {
  const t = await team(['olga', 'max', 'tia'], 'member');
  try {
    const { olga, max, root, project, setRole, read, id } = t;
    assert.equal((await read('max')).role, 'member', 'the owner chose Member for people who join');
    await max('account/projects/' + project.id + '/membership', 'DELETE', {});
    await max('account/join', 'POST', { code: project.code, password });
    assert.equal((await read('max')).role, 'member');
    await setRole('olga', 'max', 'viewer');
    await max('account/projects/' + project.id + '/membership', 'DELETE', {});
    await max('account/join', 'POST', { code: project.code, password });
    assert.equal((await read('max')).role, 'viewer', 'leaving and rejoining does not undo the owner');

    // A new password removes everyone. They return with the role they had, but Admin is chosen again.
    await setRole('olga', 'tia', 'admin'); await setRole('olga', 'max', 'viewer');
    await olga(`developer/projects/${project.id}/password`, 'PUT', { password: 'a-new-password' });
    assert.equal((await max('account/projects/' + project.id)).status, 404);
    for (const name of ['max', 'tia']) await t[name]('account/join', 'POST', { code: project.code, password: 'a-new-password' });
    assert.equal((await read('max')).role, 'viewer'); assert.equal((await read('tia')).role, 'member');

    let p = (await olga(`developer/projects/${project.id}/rows`, 'POST', { schemaVersion: 1, values: { client: 'Open lead', company: 'Hidden budget' } })).data;
    const control = (await olga(root + '/control')).data, person = control.people.find(x => x.id === id('tia'));
    assert.equal(person.role, 'member'); assert.equal(person.enabled, true);
    const limited = { enabled: true, columnIds: ['status'], rowMode: 'all', rowIds: [], expectedRevision: person.revision, schemaVersion: 1, rowsVersion: p.rowsVersion, view: { columnIds: ['client', 'status'], rowMode: 'all', rowIds: [] }, review: { mode: 'off', columnIds: [], pipeline: false } };
    assert.equal((await olga(root + '/control/' + id('tia'), 'PUT', limited)).data.role, 'custom');
    const seen = await read('tia');
    assert.equal(seen.role, 'custom'); assert.equal(JSON.stringify(seen).includes('Hidden budget'), false); assert.deepEqual(seen.editableColumnIds, ['status']);
    const tia = t.tia, patch = (values, extra) => tia(`mediator/projects/${project.id}/rows/${p.rows[0].id}`, 'PATCH', { schemaVersion: 1, rowVersion: 0, values, ...extra });
    assert.equal((await tia(`mediator/projects/${project.id}/rows`, 'POST', { schemaVersion: 1, values: { client: 'x' } })).status, 403);
    assert.equal((await patch({ status: 'Won' })).status, 400, 'closing a lead still needs a reason and approval with limited access');
    assert.equal((await patch({ status: 'Won' }, { reason: 'Signed' })).status, 202);
    assert.equal((await patch({ status: 'Contacted' })).status, 200);
    assert.equal((await tia(root + '/people')).data.people.length, 2);
    await setRole('olga', 'tia', 'member');
    assert.equal((await read('tia')).columns.length, 5);
  } finally { await t.close(); }
});

test('A lead has one status in the table and on the board, and older values are kept', async () => {
  const t = await team(['olga', 'max', 'mia'], 'member');
  try {
    const { olga, max, mia, root, project, read, id, db } = t;
    let p;
    for (const [client, status] of [['Blank', ''], ['Same as new', 'New'], ['Both set', 'In progress'], ['Untouched', 'Completed'], ['Won earlier', 'In progress']]) p = (await olga(`developer/projects/${project.id}/rows`, 'POST', { schemaVersion: 1, values: { client, status } })).data;
    // Data exactly as the earlier version saved it: a stage that is separate from the table status.
    const old = (row, stage) => db.prepare('INSERT INTO lead_workflows VALUES(?,?,?)').run(project.id, row.id, JSON.stringify({ stage, assignee: '', due: '', nextAction: 'Call', complete: false, version: 1 }));
    old(p.rows[0], 'Contacted'); old(p.rows[1], 'Qualified'); old(p.rows[2], 'Proposal sent'); old(p.rows[4], 'Won');
    const listed = (await olga('developer/workspace')).data.projects[0];
    assert.deepEqual(listed.rows.map(r => r.values.status), ['Contacted', 'Qualified', 'In progress', 'Completed', 'Won']);
    let board = (await max(root + '/pipeline')).data;
    assert.deepEqual(board.rows.map(r => r.stage), ['Contacted', 'Qualified', 'In progress', 'Completed', 'Won']);
    assert.equal(board.rows[2].earlierStage, 'Proposal sent', 'a different earlier stage is kept as a note');
    assert.equal(board.rows[4].earlierStage, 'In progress', 'a finished stage wins and the open status is kept as a note');
    assert.deepEqual(board.stages, ['New', 'Contacted', 'In progress', 'Proposal sent', 'Won', 'Lost']);

    const save = (person, row, changes) => person(`${root}/pipeline/${row.rowId}`, 'PUT', { version: row.version, rowVersion: row.rowVersion, stage: row.stage, assignee: row.assignee, due: row.due, nextAction: row.nextAction, complete: row.complete, ...changes });
    // Changing the board changes the table, and the reverse.
    assert.equal((await save(max, board.rows[0], { stage: 'Won' })).status, 200);
    assert.equal((await read('olga')).rows[0].values.status, 'Won');
    assert.equal((await save(mia, board.rows[0], { stage: 'Lost' })).status, 409, 'a stale board cannot overwrite a newer status');
    p = await read('olga');
    await olga(`developer/projects/${project.id}/rows/${p.rows[1].id}`, 'PATCH', { schemaVersion: 1, rowVersion: 0, values: { ...p.rows[1].values, status: 'Lost' } });
    board = (await max(root + '/pipeline')).data;
    assert.equal(board.rows[1].stage, 'Lost');
    assert.equal((await olga(root + '/history')).data.history.length, 2);

    // Anyone on the team can take a free lead. Only the owner or an admin moves it between people.
    let free = board.rows[3];
    assert.equal((await save(max, free, { assignee: id('mia') })).status, 403);
    assert.equal((await save(max, free, { assignee: id('max') })).status, 200);
    free = (await mia(root + '/pipeline')).data.rows[3];
    assert.equal(free.assignee, id('max'));
    assert.equal((await save(mia, free, { assignee: id('mia') })).status, 403);
    assert.equal((await save(mia, free, { nextAction: 'Send the quote', due: '2026-12-30' })).status, 200);
    free = (await max(root + '/pipeline')).data.rows[3];
    assert.equal((await save(max, free, { assignee: '' })).status, 200);
  } finally { await t.close(); }
});

test('Members paste rows without a file, up to 1,000 leads, and cannot add columns', async () => {
  const t = await team(['olga', 'max', 'vic'], 'member');
  try {
    const { olga, max, vic, root, project, setRole, read } = t;
    await setRole('olga', 'vic', 'viewer');
    const rows = Array.from({ length: 600 }, (_, i) => ({ values: ['Lead ' + i, `lead${i}@example.invalid`], sourceRow: i + 1 }));
    const input = { pasted: true, tableMode: 'append', schemaVersion: 1, rowsVersion: 0, filename: 'Pasted rows', duplicateMode: 'skip', mapping: [{ source: 0, target: 'client' }, { source: 1, target: 'email' }], rows };
    const send = (person, step, body) => person(`${root}/imports/${step}`, 'POST', body);
    assert.equal((await send(vic, 'preview', input)).status, 403);
    assert.equal((await send(max, 'preview', { ...input, mapping: [...input.mapping, { source: 1, target: 'new', name: 'Extra', type: 'text' }] })).status, 403);
    assert.equal((await send(max, 'preview', { ...input, pasted: false })).status, 400, 'a file import still needs its file');
    const preview = (await send(max, 'preview', input)).data;
    assert.equal(preview.add, 600);
    const commit = { ...input, previewHash: preview.previewHash, batchId: randomUUID() };
    assert.equal((await send(max, 'commit', commit)).data.added, 600);
    assert.equal((await send(max, 'commit', commit)).data.idempotent, true);
    const table = await read('max');
    assert.equal(table.rows.length, 600); assert.equal(table.rows[0].source, undefined); assert.equal(table.rows[0].values.status, 'New');
    assert.equal((await olga(root + '/sources')).data.sources.length, 0);
    const again = (await send(max, 'preview', { ...input, rowsVersion: table.rowsVersion })).data;
    assert.equal(again.add, 0); assert.equal(again.duplicates, 600);
    const over = (await send(max, 'preview', { ...input, rowsVersion: table.rowsVersion, duplicateMode: 'include' })).data;
    assert.match(over.errors.at(-1).message, /room for 400 more/);
    assert.equal((await olga(root + '/people')).data.changes[0].label, '600 leads');
    // A long list of rows must fit in one access update.
    const control = (await olga(root + '/control')).data, person = control.people.find(p => p.name === 'vic'), ids = table.rows.map(r => r.id);
    assert.equal((await olga(root + '/control/' + person.id, 'PUT', { enabled: true, columnIds: ['status'], rowMode: 'selected', rowIds: ids, expectedRevision: person.revision, schemaVersion: 1, rowsVersion: table.rowsVersion, view: { columnIds: ['client', 'status'], rowMode: 'selected', rowIds: ids } })).status, 200);
  } finally { await t.close(); }
});

test('The team sees new tasks, members add and comment, and anyone can hear a call for help', async () => {
  const t = await team(['olga', 'max', 'mia', 'vic'], 'member');
  try {
    const { olga, max, mia, vic, root, setRole, id } = t, base = root + '/planning';
    await setRole('olga', 'vic', 'viewer');
    await olga(base + '/settings', 'PUT', { revision: 0, settings: { enabled: true } });
    const state = async person => (await person(base)).data, patch = (person, task, body) => person(`${base}/tasks/${task.id}`, 'PATCH', { version: task.version, ...body });
    const add = async (person, body) => (await person(base + '/tasks', 'POST', body));
    assert.equal((await add(vic, { title: 'No' })).status, 403);
    const hidden = (await add(olga, { title: 'Salary review', visibility: 'assigned' })).data.id;
    assert.equal((await add(max, { title: 'Guess', blockedBy: [hidden] })).status, 400, 'a hidden task cannot be probed through links');
    const mine = (await add(max, { title: 'Build login', assignee: id('max') })).data.id;
    const find = async (person, taskId) => (await state(person)).tasks.find(task => task.id === taskId);
    assert.equal((await state(vic)).tasks.length, 1);
    assert.equal(JSON.stringify((await state(vic)).members).includes('@'), false);
    let task = await find(mia, mine);
    assert.equal(task.visibility, 'team'); assert.equal(task.canUpdate, false); assert.equal(task.canComment, true);
    assert.equal((await patch(mia, task, { action: 'status', status: 'Done' })).status, 403);
    assert.equal((await patch(mia, task, { title: 'Changed' })).status, 403);
    assert.equal((await patch(mia, task, { action: 'help', needed: true })).status, 403);

    assert.equal((await patch(max, task, { action: 'help', needed: true, message: 'Google login fails' })).status, 200);
    const beat = person => person(root + '/presence', 'POST', { tabId: randomUUID(), sequence: 1, active: true });
    assert.equal((await beat(vic)).data.unread, 1); assert.equal((await beat(max)).data.unread, 0);
    // Two people answer from the same page version. Neither comment is lost.
    assert.equal((await patch(mia, task, { action: 'comment', message: 'I can help' })).status, 200);
    assert.equal((await patch(vic, task, { action: 'comment', message: 'Check the redirect address' })).status, 200);
    assert.equal((await beat(max)).data.unread, 2, 'one notice for each comment');
    assert.equal((await max(base + '/notices', 'POST', {})).status, 200);
    assert.equal((await beat(max)).data.unread, 0);
    task = await find(max, mine);
    assert.equal(task.comments.length, 2); assert.equal(task.help.message, 'Google login fails');
    assert.equal((await patch(max, task, { action: 'status', status: 'Done' })).status, 200);
    assert.equal((await find(max, mine)).help, null, 'finishing a task ends the call for help');

    // The owner links a hidden task. The member who edits the task cannot see it and does not remove it.
    task = await find(olga, mine);
    await patch(olga, task, { relatedIds: [hidden] });
    task = await find(max, mine);
    assert.deepEqual(task.relatedIds, []);
    assert.equal((await patch(max, task, { title: 'Build Google login', relatedIds: [] })).status, 200);
    assert.deepEqual((await find(olga, mine)).relatedIds, [hidden]);
    task = await find(max, mine);
    assert.equal((await patch(max, task, { action: 'archive', archived: true })).status, 200);
    assert.equal((await patch(mia, await find(max, mine), { action: 'comment', message: 'late' })).status, 409);
  } finally { await t.close(); }
});
