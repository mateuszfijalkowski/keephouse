-- Shared expenses between the two of us. Amounts in grosze (integer), so sums never round.
-- split: 'half'   - paid by paid_by, shared 50/50 (the other owes half)
--        'full'   - paid by paid_by entirely for the other person (the other owes all)
--        'settle' - a settling payment: paid_by gave the other person money back
CREATE TABLE expenses (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  amount     INTEGER NOT NULL CHECK (amount > 0),
  paid_by    TEXT NOT NULL,
  split      TEXT NOT NULL DEFAULT 'half' CHECK (split IN ('half', 'full', 'settle')),
  category   TEXT NOT NULL DEFAULT 'inne',
  date       TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX expenses_date ON expenses(date);
