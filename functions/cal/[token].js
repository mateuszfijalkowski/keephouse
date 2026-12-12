// The shared calendar as an iCalendar feed, for "Subscribe to calendar" in the iPhone's Calendar app.
// The Calendar app cannot sign in, so this path is left open in Cloudflare Access and guarded by the random token in
// the URL instead (meta.ics_token). Events, plus chores on their due day.
import { addDays } from '../../lib/dates.js';

const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`);
const ymd = (d) => d.replace(/-/g, '');
const hm = (t) => t.replace(':', '') + '00';

// RFC 5545 wants lines folded at 75 octets.
function fold(line) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out = [];
  let cur = '';
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
    }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const WARSAW = [
  'BEGIN:VTIMEZONE', 'TZID:Europe/Warsaw',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE',
];

export async function onRequestGet({ params, env }) {
  const token = String(params.token || '').replace(/\.ics$/, '');
  const expected = (await env.DB.prepare("SELECT value FROM meta WHERE key = 'ics_token'").first())?.value;
  if (!expected || token !== expected) return new Response('Not found', { status: 404 });

  const [events, chores, people] = await Promise.all([
    env.DB.prepare('SELECT * FROM events ORDER BY date').all(),
    env.DB.prepare('SELECT * FROM chores ORDER BY due').all(),
    env.DB.prepare('SELECT email, name FROM people').all(),
  ]);
  const names = new Map(people.results.map((p) => [p.email, p.name]));
  const whoLabel = (w) => (w === 'oboje' ? '' : ` (${names.get(w) || w.split('@')[0]})`);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Keephouse//PL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Keephouse', 'X-WR-TIMEZONE:Europe/Warsaw', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', ...WARSAW];
  for (const e of events.results) {
    lines.push('BEGIN:VEVENT', `UID:event-${e.id}@keephouse`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(e.title + whoLabel(e.who))}`);
    if (e.time) {
      const end = e.end_time || `${String(Math.min(23, Number(e.time.slice(0, 2)) + 1)).padStart(2, '0')}:${e.time.slice(3)}`;
      lines.push(`DTSTART;TZID=Europe/Warsaw:${ymd(e.date)}T${hm(e.time)}`, `DTEND;TZID=Europe/Warsaw:${ymd(e.date)}T${hm(end)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${ymd(e.date)}`, `DTEND;VALUE=DATE:${ymd(addDays(e.date, 1))}`);
    }
    if (e.note) lines.push(`DESCRIPTION:${esc(e.note)}`);
    lines.push('END:VEVENT');
  }
  for (const c of chores.results) {
    lines.push('BEGIN:VEVENT', `UID:chore-${c.id}-${c.due}@keephouse`, `DTSTAMP:${stamp}`, `SUMMARY:${esc('☐ ' + c.title + whoLabel(c.who))}`,
      `DTSTART;VALUE=DATE:${ymd(c.due)}`, `DTEND;VALUE=DATE:${ymd(addDays(c.due, 1))}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
