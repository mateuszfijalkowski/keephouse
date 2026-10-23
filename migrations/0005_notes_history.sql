-- Notes ("karteczki"): short messages or drawings made on a phone, shown on the kitchen panel until someone takes them
-- down. drawing = JSON strokes {"s":[{"c":"#rrggbb","w":width,"p":[x,y,x,y,…]}]} on a 600x400 grid, or NULL.
CREATE TABLE notes (
  id         TEXT PRIMARY KEY,
  text       TEXT NOT NULL DEFAULT '',
  drawing    TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Everything ever put on the shopping list, for the one-tap suggestions under the add field. key = lowercased name.
CREATE TABLE shopping_history (
  key        TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  count      INTEGER NOT NULL DEFAULT 0,
  last_added TEXT NOT NULL
);

-- Start from what is on the list now (SQLite's lower() only folds ASCII; the app folds the rest when it adds).
INSERT INTO shopping_history (key, name, count, last_added)
  SELECT lower(name), name, count(*), max(created_at) FROM shopping GROUP BY lower(name);
