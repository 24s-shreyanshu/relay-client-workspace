import { allStatuses } from './lead-status.js';

export const pasteLimits = { rows: 1000, columns: 50, fields: 20 };
const simple = value => String(value ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const isEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const isPhone = value => /^[+\d\s().-]+$/.test(value) && value.replace(/\D/g, '').length >= 7 && !readDate(value, true);
const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// Excel and Google Sheets copy cells separated by tabs, with quotes around cells that hold a line break, tab or quote.
export function readPasted(text) {
  const input = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = input.split('\n').filter(line => line.trim());
  const separator = input.includes('\t') ? '\t' : lines.length && lines.every(line => line.includes(',')) ? ',' : '\t';
  const rows = [];
  let row = [], index = 0;
  const ends = character => character === undefined || character === separator || character === '\n';
  while (index <= input.length) {
    let value = '';
    if (input[index] === '"') {
      let at = index + 1, quoted = '';
      while (at < input.length) {
        if (input[at] === '"' && input[at + 1] === '"') { quoted += '"'; at += 2; }
        else if (input[at] === '"') break;
        else quoted += input[at++];
      }
      if (input[at] === '"' && ends(input[at + 1])) { value = quoted; index = at + 1; }
    }
    if (!value) while (!ends(input[index])) value += input[index++];
    row.push(value.replace(/\s*\n\s*/g, ' ').trim());
    if (input[index] !== separator) { if (row.some(Boolean)) rows.push(row); row = []; }
    index += 1;
  }
  const width = Math.max(0, ...rows.map(cells => cells.length));
  if (!rows.length) throw new Error('No rows found. Copy the cells in Excel first, then paste them here.');
  if (rows.length > pasteLimits.rows + 1) throw new Error(`Paste up to ${pasteLimits.rows.toLocaleString('en')} rows at a time.`);
  if (width > pasteLimits.columns) throw new Error(`Paste up to ${pasteLimits.columns} columns at a time.`);
  return rows.map(cells => Array.from({ length: width }, (_, column) => cells[column] ?? ''));
}

const iso = (year, month, day) => {
  const text = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const date = new Date(text + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : null;
};
const fullYear = year => year.length === 2 ? 2000 + Number(year) : Number(year);
export function readDate(value, dayFirst) {
  const text = String(value).trim().replace(/[T\s]+\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?\s*([ap]m|z)?$/i, '');
  let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (match) return iso(match[1], match[2], match[3]);
  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/);
  if (match) return dayFirst ? iso(fullYear(match[3]), match[2], match[1]) : iso(fullYear(match[3]), match[1], match[2]);
  match = text.match(/^(\d{1,2})[-\s]([a-z]{3,9})[-\s,]+(\d{4}|\d{2})$/i);
  if (match) return iso(fullYear(match[3]), months.indexOf(match[2].slice(0, 3).toLowerCase()) + 1, match[1]);
  match = text.match(/^([a-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/i);
  if (match) return iso(match[3], months.indexOf(match[1].slice(0, 3).toLowerCase()) + 1, match[2]);
  return null;
}
// 23/12 can only be day first and 12/23 only month first. 'either' means the column does not say.
export function dateOrder(values) {
  let either = false;
  for (const value of values) {
    const match = String(value).trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}\b/);
    if (!match) continue;
    if (Number(match[1]) > 12) return 'day';
    if (Number(match[2]) > 12) return 'month';
    if (match[1] !== match[2]) either = true;
  }
  return either ? 'either' : 'clear';
}
export const readStatus = value => allStatuses.find(status => simple(status) === simple(value)) || null;

const filled = (rows, column) => rows.map(row => row[column]).filter(Boolean);
const all = (values, check) => values.length > 0 && values.every(check);
function kind(values) {
  if (all(values, isEmail)) return 'email';
  if (all(values, value => readDate(value, true) || readDate(value, false))) return 'date';
  if (all(values, isPhone)) return 'phone';
  if (all(values, readStatus)) return 'status';
  return 'text';
}
const names = {
  person: ['name', 'client', 'clientname', 'customer', 'customername', 'lead', 'leadname', 'contact', 'contactname', 'contactperson', 'fullname', 'person'],
  company: ['company', 'companyname', 'business', 'businessname', 'organisation', 'organization', 'firm', 'shop', 'shopname'],
  email: ['email', 'emailid', 'emailaddress', 'mail'],
  phone: ['phone', 'phonenumber', 'phoneno', 'mobile', 'mobilenumber', 'mobileno', 'contactnumber', 'contactno', 'whatsapp', 'whatsappnumber', 'telephone', 'number'],
  status: ['status', 'leadstatus', 'stage', 'leadstage'],
  other: ['date', 'notes', 'note', 'remarks', 'comment', 'comments', 'city', 'address', 'location', 'source', 'website', 'industry', 'category', 'budget', 'owner', 'followup', 'followupdate', 'srno', 'sno', 'id', 'lastupdated'],
};
const known = new Set(Object.values(names).flat());

export function firstRowIsHeader(rows, columns) {
  const [first, ...rest] = rows;
  const cells = first.filter(Boolean);
  if (!cells.length || cells.some(cell => isEmail(cell) || isPhone(cell) || readDate(cell, true) || readDate(cell, false))) return false;
  const existing = new Set(columns.map(column => simple(column.name)));
  if (cells.some(cell => existing.has(simple(cell)) || known.has(simple(cell)))) return true;
  return rest.length > 0 && first.some((cell, column) => cell && kind([cell]) === 'text' && kind(filled(rest, column)) !== 'text');
}

// Suggests where each pasted column goes: an existing column, a new one, or nowhere.
export function matchColumns(headers, rows, columns, canAdd) {
  const width = rows[0]?.length ?? headers?.length ?? 0;
  const free = new Set(columns.map(column => column.id)), targets = Array(width).fill(null);
  const claim = (source, find) => {
    if (targets[source]) return;
    const column = columns.find(item => free.has(item.id) && find(item));
    if (column) { targets[source] = column.id; free.delete(column.id); }
  };
  const kinds = Array.from({ length: width }, (_, source) => kind(filled(rows, source)));
  const sources = [...kinds.keys()];
  const fits = (column, source) => column.type === 'text' || !filled(rows, source).length || column.type === kinds[source];
  if (headers) for (const source of sources) if (headers[source]) claim(source, column => simple(column.name) === simple(headers[source]) && fits(column, source));
  if (headers) for (const source of sources) for (const group of ['person', 'company']) if (names[group].includes(simple(headers[source]))) claim(source, column => column.type === 'text' && names[group].includes(simple(column.name)));
  for (const source of sources) if (kinds[source] !== 'text') claim(source, column => column.type === kinds[source] && (!headers || column.type !== 'date'));
  if (!headers) for (const source of sources) if (kinds[source] === 'text' && filled(rows, source).length) claim(source, column => column.type === 'text');
  return targets.map((target, source) => target || (canAdd && filled(rows, source).length ? 'new' : 'skip'));
}

// Names for columns made from the pasted headers: never blank, never repeated, and never a second “Status”.
export function newColumns(headers, rows, taken = []) {
  const used = new Set(taken.map(name => name.trim().toLowerCase()));
  const width = rows[0]?.length ?? headers?.length ?? 0;
  return Array.from({ length: width }, (_, source) => {
    const base = (headers?.[source] || `Column ${source + 1}`).slice(0, 50);
    let name = base;
    for (let copy = 2; used.has(name.toLowerCase()); copy += 1) name = copy === 2 && taken.length ? `${base} (Excel)` : `${base} ${copy}`;
    used.add(name.toLowerCase());
    const values = filled(rows, source), found = kind(values);
    return { name, type: found === 'status' && !/status|stage/i.test(base) ? 'text' : found };
  });
}

export function readCell(value, type, dayFirst) {
  if (!value) return '';
  if (type === 'date') return readDate(value, dayFirst) || value;
  if (type === 'status') return readStatus(value) || value;
  return value;
}
