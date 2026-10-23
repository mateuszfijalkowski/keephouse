-- Expenses: a 'custom' split with an exact amount for the person who did not pay (share, grosze), and a link to the
-- recurring expense that created a row. SQLite cannot change a CHECK, so the table is rebuilt; every row is kept.
CREATE TABLE expenses_new (
  id           TEXT PRIMARY KEY,
  title        TEXT NOT NULL,
  amount       INTEGER NOT NULL CHECK (amount > 0),
  paid_by      TEXT NOT NULL,
  split        TEXT NOT NULL DEFAULT 'half' CHECK (split IN ('half', 'full', 'settle', 'custom')),
  share        INTEGER,  -- 'custom' only: what the other person owes, 0..amount
  category     TEXT NOT NULL DEFAULT 'inne',
  date         TEXT NOT NULL,
  recurring_id TEXT,
  created_by   TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  CHECK (split <> 'custom' OR (share IS NOT NULL AND share >= 0 AND share <= amount))
);
INSERT INTO expenses_new (id, title, amount, paid_by, split, category, date, created_by, created_at)
  SELECT id, title, amount, paid_by, split, category, date, created_by, created_at FROM expenses;
DROP TABLE expenses;
ALTER TABLE expenses_new RENAME TO expenses;
CREATE INDEX expenses_date ON expenses(date);

-- Rent, subscriptions, bills: added to expenses automatically on next_date, then next_date moves on by rule
-- (same rules as chores: 'monthly:10', 'weekly:1', 'days:14').
CREATE TABLE recurring_expenses (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  amount     INTEGER NOT NULL CHECK (amount > 0),
  paid_by    TEXT NOT NULL,
  split      TEXT NOT NULL DEFAULT 'half' CHECK (split IN ('half', 'full', 'custom')),
  share      INTEGER,
  category   TEXT NOT NULL DEFAULT 'rachunki',
  rule       TEXT NOT NULL,
  next_date  TEXT NOT NULL,
  active     INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  CHECK (split <> 'custom' OR (share IS NOT NULL AND share >= 0 AND share <= amount))
);
