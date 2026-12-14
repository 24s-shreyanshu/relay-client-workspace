const statuses = ['New', 'In progress', 'Awaiting review', 'Completed'];
const isoDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value+'T00:00:00Z')) && new Date(value+'T00:00:00Z').toISOString().slice(0,10) === value;
export function fileFields(headers, rows) {
  if (!Array.isArray(headers) || !headers.length || headers.length > 20) throw new Error('Automatic tables need between 1 and 20 named columns.');
  const names = new Set();
  return headers.map((header, source) => {
    const name = String(header).trim();
    if (!name || name.length > 60) throw new Error(`Column ${source+1} needs a field name between 1 and 60 characters. Update the file header and upload again.`);
    if (names.has(name.toLocaleLowerCase())) throw new Error(`The file has more than one “${name}” column. Give each header a unique name and upload again.`);
    names.add(name.toLocaleLowerCase());
    if (rows.some(row => row.values.slice(headers.length).some(value => String(value).trim()))) throw new Error('Some rows have more values than the header. Add the missing column names to your file.');
    const values = rows.map(row => String(row.values[source] ?? '').trim()).filter(Boolean);
    const all = check => values.length > 0 && values.every(check);
    const type = /email/i.test(name) && all(value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) ? 'email'
      : /phone|mobile|telephone|contact.?number/i.test(name) && all(value => /^[+\d\s().-]+$/.test(value)) ? 'phone'
      : /date|updated|deadline|due/i.test(name) && all(isoDate) ? 'date'
      : /status/i.test(name) && all(value => statuses.includes(value)) ? 'status' : 'text';
    return { source, target: 'new', name, type };
  });
}
