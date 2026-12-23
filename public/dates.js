// The local calendar day as 2026-12-31, the format every due date is saved in.
export const today = (time = Date.now()) => {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
export const isLate = due => Boolean(due) && due < today();
export function showDate(value) {
  const date = new Date(value + 'T12:00:00');
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}
export function dueLabel(due) {
  const days = Math.round((new Date(due + 'T12:00:00') - new Date(today() + 'T12:00:00')) / 86400000);
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  if (days < 0) return days === -1 ? '1 day late' : `${-days} days late`;
  return 'Due ' + showDate(due);
}
export const showTime = time => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(time);
