// Recurring expenses become real expenses on their date. Called by the cron Worker every morning and by the API when
// the app loads, so a missed run catches up. Each occurrence has a deterministic id (rec-<id>-<date>) and is inserted
// with OR IGNORE, so two runs at once never add it twice.
import { nextDue } from './dates.js';

const MAX_CATCH_UP = 24;   // occurrences per recurring expense in one run (two years of a monthly one)

/** Adds every occurrence due on or before `day`. Returns how many expenses were added. */
export async function materializeRecurring(env, day) {
  const due = (await env.DB.prepare('SELECT * FROM recurring_expenses WHERE active = 1 AND next_date <= ?').bind(day).all()).results;
  if (!due.length) return 0;
  const stmts = [];
  let added = 0;
  const now = new Date().toISOString();
  for (const r of due) {
    let d = r.next_date;
    for (let n = 0; d <= day && n < MAX_CATCH_UP; n++) {
      stmts.push(env.DB.prepare('INSERT OR IGNORE INTO expenses (id, title, amount, paid_by, split, share, category, date, recurring_id, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(`rec-${r.id}-${d}`, r.title, r.amount, r.paid_by, r.split, r.share, r.category, d, r.id, r.created_by, now));
      added++;
      d = nextDue(r.rule, d);
    }
    stmts.push(env.DB.prepare('UPDATE recurring_expenses SET next_date = ? WHERE id = ? AND next_date = ?').bind(d, r.id, r.next_date));
  }
  stmts.push(env.DB.prepare("UPDATE meta SET value = CAST(value AS INTEGER) + 1 WHERE key = 'version'"));
  await env.DB.batch(stmts);
  return added;
}
