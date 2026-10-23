// Dates as 'YYYY-MM-DD' in Europe/Warsaw, and the next due date of a recurring chore.

export const TZ = 'Europe/Warsaw';
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(new Date());
}

// Calendar arithmetic on plain dates, done in UTC so DST never shifts a day.
export function addDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function isoWeekday(date) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

export function validRule(rule) {
  return rule === 'once'
    || /^days:([1-9]\d{0,2})$/.test(rule)
    || /^weekly:[1-7](,[1-7]){0,6}$/.test(rule)
    || /^monthly:([1-9]|[12]\d|3[01])$/.test(rule);
}

/** The next due date strictly after `from`, or null for a one-off chore. */
export function nextDue(rule, from) {
  if (rule === 'once') return null;
  const [kind, arg] = rule.split(':');
  if (kind === 'days') return addDays(from, Number(arg));
  if (kind === 'weekly') {
    const days = arg.split(',').map(Number);
    for (let i = 1; i <= 7; i++) {
      const d = addDays(from, i);
      if (days.includes(isoWeekday(d))) return d;
    }
  }
  if (kind === 'monthly') {
    const want = Number(arg);
    const [y, m] = from.split('-').map(Number);
    for (let k = 0; k < 3; k++) {
      const year = y + Math.floor((m - 1 + k) / 12);
      const month = ((m - 1 + k) % 12) + 1;
      const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const d = `${year}-${String(month).padStart(2, '0')}-${String(Math.min(want, last)).padStart(2, '0')}`;
      if (d > from) return d;
    }
  }
  return addDays(from, 1);
}
