-- Push notifications: one row per phone that allowed them (a person can have several).
CREATE TABLE push_subscriptions (
  endpoint   TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX push_subscriptions_email ON push_subscriptions(email);

-- What each person wants: 'changes' = when the other one adds something, 'morning' = the 8:00 summary.
CREATE TABLE push_prefs (
  email   TEXT PRIMARY KEY,
  changes INTEGER NOT NULL DEFAULT 1,
  morning INTEGER NOT NULL DEFAULT 1
);

-- When a kind of notification last went to someone, so a run of additions becomes one notification.
CREATE TABLE push_throttle (
  email   TEXT NOT NULL,
  kind    TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  PRIMARY KEY (email, kind)
);
