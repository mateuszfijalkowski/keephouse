// Weekly snapshot of all household data into KV (binding BACKUPS), keeping the newest KEEP. A snapshot is JSON: the
// rows of every data table plus the migration it was taken at, so tools/snapshot-to-sql.mjs can turn it back into SQL.
// Phone push subscriptions and throttle timestamps are left out: they are re-created by enabling notifications.

export const BACKUP_TABLES = ['people', 'shopping', 'meals', 'events', 'chores', 'expenses', 'recurring_expenses', 'notes', 'shopping_history', 'push_prefs', 'meta'];
const KEEP = 12;
const PREFIX = 'snapshot/';

export async function takeSnapshot(env) {
  const tables = {};
  for (const t of BACKUP_TABLES) tables[t] = (await env.DB.prepare(`SELECT * FROM ${t}`).all()).results;
  const migration = await env.DB.prepare('SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1').first().catch(() => null);
  const at = new Date().toISOString();
  const snapshot = { app: 'keephouse', version: 1, at, migration: migration?.name || null, tables };
  const key = `${PREFIX}${at.slice(0, 19).replace(/:/g, '-')}Z.json`;
  await env.BACKUPS.put(key, JSON.stringify(snapshot), { metadata: { rows: Object.fromEntries(BACKUP_TABLES.map((t) => [t, tables[t].length])) } });

  // Keep the newest KEEP; keys sort by date because the name is the ISO time.
  const keys = (await env.BACKUPS.list({ prefix: PREFIX })).keys.map((k) => k.name).sort();
  const old = keys.slice(0, Math.max(0, keys.length - KEEP));
  for (const k of old) await env.BACKUPS.delete(k);
  return { key, rows: Object.fromEntries(BACKUP_TABLES.map((t) => [t, tables[t].length])), removed: old.length };
}
