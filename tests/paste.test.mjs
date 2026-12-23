import test from 'node:test';
import assert from 'node:assert/strict';
import { dateOrder, firstRowIsHeader, matchColumns, newColumns, readCell, readDate, readPasted } from '../public/paste-parser.js';
import * as shown from '../public/lead-status.js';
import * as saved from '../workspace-access.mjs';

const columns = [['client', 'Client name', 'text'], ['company', 'Company', 'text'], ['email', 'Email address', 'email'], ['status', 'Status', 'status'], ['date', 'Last updated', 'date']].map(([id, name, type]) => ({ id, name, type }));

test('The page and the server use the same status list', () => {
  assert.deepEqual(shown.leadStatuses, saved.leadStatuses);
  assert.deepEqual(shown.allStatuses, saved.allStatuses);
});

test('Copied Excel cells keep quotes, line breaks, commas and blank cells', () => {
  assert.deepEqual(readPasted('Name\tNote\r\nAsha\t"Call ""after"" 5\nand email"\r\nRavi\t\r\n'), [['Name', 'Note'], ['Asha', 'Call "after" 5 and email'], ['Ravi', '']]);
  assert.deepEqual(readPasted('Smith, John\t5" pipe\n"Quoted" start\tx'), [['Smith, John', '5" pipe'], ['"Quoted" start', 'x']]);
  assert.deepEqual(readPasted('""\tx\n\n\ty'), [['', 'x'], ['', 'y']]);
  assert.deepEqual(readPasted('a,b\nc,"d, e"'), [['a', 'b'], ['c', 'd, e']]);
  assert.deepEqual(readPasted('One name\nAnother name'), [['One name'], ['Another name']]);
  assert.throws(() => readPasted(' \n\t'), /No rows found/);
  assert.throws(() => readPasted('x\n'.repeat(1002)), /1,000 rows/);
});

test('Dates follow the order the column shows, and impossible dates are left for the person to fix', () => {
  assert.equal(readDate('23/12/2026', true), '2026-12-23');
  assert.equal(readDate('12/23/2026', false), '2026-12-23');
  assert.equal(readDate('5-Jan-27', true), '2027-01-05');
  assert.equal(readDate('Dec 3, 2026', true), '2026-12-03');
  assert.equal(readDate('2026-12-03 10:30', true), '2026-12-03');
  assert.equal(readDate('31/02/2026', true), null);
  assert.equal(readDate('5 Foo 2026', true), null);
  assert.equal(dateOrder(['01/02/2026', '23/12/2026']), 'day');
  assert.equal(dateOrder(['01/02/2026', '12/23/2026']), 'month');
  assert.equal(dateOrder(['01/02/2026']), 'either');
  assert.equal(dateOrder(['5-Jan-27', '03/03/2026']), 'clear');
  assert.equal(readCell('tomorrow', 'date', true), 'tomorrow');
  assert.equal(readCell('in-progress', 'status', true), 'In progress');
});

test('Columns are matched by name first, then by what they hold', () => {
  const rows = [['Asha', 'asha@example.invalid', '98765 43210', 'won', '23/12/2026']];
  const headers = ['Name', 'E-mail', 'Mobile', 'Lead Status', 'Follow up'];
  assert.equal(firstRowIsHeader([headers, ...rows], columns), true);
  assert.equal(firstRowIsHeader([...rows, ...rows], columns), false);
  assert.deepEqual(matchColumns(headers, rows, columns, true), ['client', 'email', 'new', 'status', 'new']);
  assert.deepEqual(matchColumns(headers, rows, columns, false), ['client', 'email', 'skip', 'status', 'skip']);
  assert.deepEqual(matchColumns(null, rows, columns, false), ['client', 'email', 'skip', 'status', 'date']);
  // Free-text statuses never go into the status menu, where they would be rejected.
  const own = [['Asha', 'Call back later']];
  assert.deepEqual(matchColumns(['Name', 'Status'], own, columns, true), ['client', 'new']);
  assert.deepEqual(newColumns(['Name', 'Status'], own, columns.map(c => c.name))[1], { name: 'Status (Excel)', type: 'text' });
  assert.deepEqual(newColumns(['City', 'City', ''], [['Pune', 'Delhi', 'x']]).map(c => c.name), ['City', 'City 2', 'Column 3']);
});
