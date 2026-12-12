-- Keephouse: initial schema. Dates are local 'YYYY-MM-DD' strings (Europe/Warsaw), times 'HH:MM'.

CREATE TABLE people (
  email TEXT PRIMARY KEY,
  name  TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#5B8DEF'
);

CREATE TABLE shopping (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  qty        TEXT NOT NULL DEFAULT '',
  done       INTEGER NOT NULL DEFAULT 0,
  done_at    TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- One dinner per day; ingredients one per line, so they can go straight onto the shopping list.
CREATE TABLE meals (
  date        TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  ingredients TEXT NOT NULL DEFAULT '',
  note        TEXT NOT NULL DEFAULT '',
  updated_by  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE events (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  date       TEXT NOT NULL,
  time       TEXT,              -- NULL = all day
  end_time   TEXT,
  who        TEXT NOT NULL DEFAULT 'oboje',  -- 'oboje' or a person's email
  note       TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX events_date ON events(date);

-- rule: 'once' | 'days:N' (every N days) | 'weekly:1,4' (ISO weekdays, Mon=1) | 'monthly:10' (day of month)
CREATE TABLE chores (
  id           TEXT PRIMARY KEY,
  title        TEXT NOT NULL,
  who          TEXT NOT NULL DEFAULT 'oboje',
  rule         TEXT NOT NULL DEFAULT 'once',
  due          TEXT NOT NULL,
  last_done_at TEXT,
  last_done_by TEXT,
  created_by   TEXT NOT NULL,
  created_at   TEXT NOT NULL
);

-- 'version' goes up on every write, so clients poll one cheap number; 'ics_token' guards the calendar feed.
CREATE TABLE meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO meta (key, value) VALUES ('version', '0');
INSERT INTO meta (key, value) VALUES ('ics_token', lower(hex(randomblob(16))));
