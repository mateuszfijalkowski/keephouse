// keephouse-cron: books recurring expenses and sends the 8:00 morning summary for each of us (events, chores due, today's
// dinner) as a push notification; on Mondays it takes the weekly backup instead (lib/backup.js).
// Runs at 06:00 and 07:00 UTC; only the run that falls on 8:00 in Warsaw sends, so summer and winter time both work.
// Shares the app's D1 database and push code (../lib).
import { allowedEmails } from '../lib/auth.js';
import { TZ, today } from '../lib/dates.js';
import { displayName, prefs, sendTo } from '../lib/push.js';
import { materializeRecurring } from '../lib/recurring.js';
import { takeSnapshot } from '../lib/backup.js';

const warsawHour = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));

async function summaryFor(env, email, day) {
  const [events, chores, meal] = await Promise.all([
    env.DB.prepare("SELECT title, time FROM events WHERE date = ? AND (who = 'oboje' OR who = ?) ORDER BY time IS NOT NULL, time").bind(day, email).all(),
    env.DB.prepare("SELECT title, due FROM chores WHERE due <= ? AND (who = 'oboje' OR who = ?) ORDER BY due").bind(day, email).all(),
    env.DB.prepare('SELECT title FROM meals WHERE date = ?').bind(day).first(),
  ]);
  const lines = [];
  if (events.results.length) lines.push(`Kalendarz: ${events.results.map((e) => (e.time ? `${e.title} ${e.time}` : e.title)).join(', ')}`);
  if (chores.results.length) {
    const late = chores.results.filter((c) => c.due < day).length;
    lines.push(`Obowiązki: ${chores.results.map((c) => c.title).join(', ')}${late ? ` (zaległe: ${late})` : ''}`);
  }
  if (meal) lines.push(`Obiad: ${meal.title}`);
  return lines;
}

export async function sendMorning(env, { force = false } = {}) {
  if (!force && warsawHour() !== 8) return 'not 8:00 in Warsaw';
  const day = today();
  const out = [];
  for (const email of allowedEmails(env)) {
    if (!(await prefs(env, email)).morning) continue;
    const lines = await summaryFor(env, email, day);
    if (!lines.length) continue;            // nothing today: no notification at all
    const name = await displayName(env, email);
    const sent = await sendTo(env, email, { title: `Dzień dobry, ${name}`, body: lines.join('\n'), tab: 'kalendarz', tag: 'rano' }, { ttl: 3 * 3600 });
    out.push(`${email}: ${sent}`);
  }
  return out.join('; ') || 'nothing to send';
}

export default {
  async scheduled(controller, env, ctx) {
    if (controller.cron === '30 2 * * 1') {
      ctx.waitUntil(takeSnapshot(env).then((r) => console.log('backup:', JSON.stringify(r))));
      return;
    }
    // Book recurring expenses first (both runs may try; the second finds nothing), then the summary.
    ctx.waitUntil(materializeRecurring(env, today())
      .then((n) => console.log('recurring booked:', n))
      .then(() => sendMorning(env))
      .then((r) => console.log('morning:', r)));
  },
};
