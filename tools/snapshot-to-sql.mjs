// Turns a weekly snapshot (backups\kv\*.json) back into SQL that replaces the data tables' contents.
//   node tools/snapshot-to-sql.mjs backups/kv/2026-10-26T02-30-00Z.json > restore.sql
//   npx wrangler d1 execute DB --remote --file restore.sql      <- overwrites the live data; export first!
// For "undo the last few days" D1's own Time Travel (7 days on the free plan) is simpler:
//   npx wrangler d1 time-travel restore keephouse --timestamp=<unix seconds>
import { readFileSync, readdirSync } from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('usage: node tools/snapshot-to-sql.mjs <snapshot.json>');
  process.exit(1);
}
const snap = JSON.parse(readFileSync(file, 'utf8'));
// Snapshots taken before the rename to Keephouse say 'dom'.
if (!['keephouse', 'dom'].includes(snap.app) || !snap.tables) throw new Error('not a Keephouse snapshot');

const latest = readdirSync(new URL('../migrations/', import.meta.url)).filter((f) => f.endsWith('.sql')).sort().pop();
if (snap.migration && snap.migration !== latest) {
  console.error(`warning: snapshot taken at migration ${snap.migration}, the schema is now at ${latest}; check the columns`);
}

const lit = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const out = [`-- Keephouse restore from ${snap.at} (${file})`];
for (const [table, rows] of Object.entries(snap.tables)) {
  out.push(`DELETE FROM ${table};`);
  for (const row of rows) {
    const cols = Object.keys(row);
    out.push(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((c) => lit(row[c])).join(', ')});`);
  }
}
// Open apps compare this number and reload everything when it changed.
out.push("UPDATE meta SET value = CAST(value AS INTEGER) + 1 WHERE key = 'version';");
process.stdout.write(out.join('\n') + '\n');
