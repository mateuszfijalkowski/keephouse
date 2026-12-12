-- Demo data for screenshots and trying Keephouse out (npm run demo:db, then npm run demo): placeholder people and
-- placeholder content, so it is obvious none of it is real. Every date is relative to today, so the demo always looks
-- current. Replaces the demo database's data.
DELETE FROM people; DELETE FROM shopping; DELETE FROM shopping_history; DELETE FROM meals; DELETE FROM events;
DELETE FROM chores; DELETE FROM expenses; DELETE FROM recurring_expenses; DELETE FROM notes;

INSERT INTO people (email, name, color) VALUES
  ('osoba.a@example.com', 'Osoba A', '#E8618C'),
  ('osoba.b@example.com', 'Osoba B', '#5B8DEF');

INSERT INTO shopping (id, name, qty, done, done_at, created_by, created_at) VALUES
  ('s1', 'Przykładowy produkt 1', '', 0, NULL, 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-5 hours')),
  ('s2', 'Przykładowy produkt 2', '2', 0, NULL, 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-4 hours')),
  ('s3', 'Przykładowy produkt 3', '', 0, NULL, 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-3 hours')),
  ('s4', 'Przykładowy produkt 4', '500 g', 0, NULL, 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 hours')),
  ('s5', 'Przykładowy produkt 5', '', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-20 minutes'), 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 days'));

INSERT INTO shopping_history (key, name, count, last_added) VALUES
  ('przykładowy produkt 1', 'Przykładowy produkt 1', 6, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-5 hours')),
  ('przykładowy produkt 2', 'Przykładowy produkt 2', 5, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-4 hours')),
  ('przykładowy produkt 6', 'Przykładowy produkt 6', 4, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-3 days')),
  ('przykładowy produkt 7', 'Przykładowy produkt 7', 3, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-6 days'));

-- Dinners: the whole current week (Monday to Sunday), and one older one for "Dawno nie było".
INSERT INTO meals (date, title, ingredients, note, updated_by, updated_at) VALUES
  (date('now', 'localtime', '-6 days', 'weekday 1'), 'Przykładowy obiad 1', 'składnik 1
składnik 2', '', 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-8 days')),
  (date('now', 'localtime', '-6 days', 'weekday 1', '+1 days'), 'Przykładowy obiad 2', 'składnik 1
składnik 2', '', 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-8 days')),
  (date('now', 'localtime', '-6 days', 'weekday 1', '+2 days'), 'Przykładowy obiad 3', 'składnik 1
składnik 2
składnik 3', '', 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-8 days')),
  (date('now', 'localtime', '-6 days', 'weekday 1', '+3 days'), 'Przykładowy obiad 4', 'składnik 1', 'przykładowa notatka', 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-8 days')),
  (date('now', 'localtime', '-6 days', 'weekday 1', '+4 days'), 'Przykładowy obiad 5', 'składnik 1
składnik 2', '', 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-8 days')),
  (date('now', 'localtime', '-6 days', 'weekday 1', '+5 days'), 'Przykładowy obiad 6', 'składnik 1
składnik 2
składnik 3', '', 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 days')),
  (date('now', 'localtime', '-6 days', 'weekday 1', '+6 days'), 'Przykładowy obiad 7', 'składnik 1
składnik 2', '', 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 days')),
  (date('now', 'localtime', '-30 days'), 'Przykładowy obiad 8', 'składnik 1
składnik 2', '', 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-31 days'));

-- Calendar: who = 'oboje' (everyone) or one person.
INSERT INTO events (id, title, date, time, end_time, who, note, created_by, created_at) VALUES
  ('e1', 'Przykładowe wydarzenie 1', date('now', 'localtime'), '10:00', '11:00', 'osoba.b@example.com', '', 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-5 days')),
  ('e2', 'Przykładowe wydarzenie 2', date('now', 'localtime'), '18:00', NULL, 'oboje', '', 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-4 days')),
  ('e3', 'Przykładowe wydarzenie 3', date('now', 'localtime', '+1 days'), '12:00', NULL, 'oboje', '', 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 days')),
  ('e4', 'Przykładowe wydarzenie 4', date('now', 'localtime', '+3 days'), '16:30', '17:30', 'osoba.a@example.com', '', 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-9 days')),
  ('e5', 'Przykładowe wydarzenie 5', date('now', 'localtime', '+6 days'), NULL, NULL, 'oboje', 'przykładowa notatka', 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 days')),
  ('e6', 'Przykładowe wydarzenie 6', date('now', 'localtime', '+10 days'), '09:00', NULL, 'osoba.b@example.com', '', 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-3 days'));

-- Chores: rule 'once' | 'days:N' | 'weekly:1,4' (Mon=1) | 'monthly:10'.
INSERT INTO chores (id, title, who, rule, due, last_done_at, last_done_by, created_by, created_at) VALUES
  ('c1', 'Przykładowy obowiązek 1', 'osoba.a@example.com', 'days:4', date('now', 'localtime', '-1 days'), NULL, NULL, 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days')),
  ('c2', 'Przykładowy obowiązek 2', 'oboje', 'days:3', date('now', 'localtime'), NULL, NULL, 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days')),
  ('c3', 'Przykładowy obowiązek 3', 'osoba.b@example.com', 'days:7', date('now', 'localtime', '+2 days'), NULL, NULL, 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days')),
  ('c4', 'Przykładowy obowiązek 4', 'oboje', 'monthly:15', date('now', 'localtime', '+3 days'), NULL, NULL, 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-60 days')),
  ('c5', 'Przykładowy obowiązek 5', 'oboje', 'once', date('now', 'localtime', '+12 days'), NULL, NULL, 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 days'));

-- Expenses (amounts in grosze). split: 'half' | 'full' (all for the other) | 'custom' (share = the other's part) | 'settle'.
INSERT INTO expenses (id, title, amount, paid_by, split, share, category, date, recurring_id, created_by, created_at) VALUES
  ('x1', 'Przykładowy wydatek 1', 10000, 'osoba.a@example.com', 'half', NULL, 'jedzenie', date('now', 'localtime', '-1 days'), NULL, 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 days')),
  ('x2', 'Przykładowy wydatek 2', 6000, 'osoba.b@example.com', 'half', NULL, 'rozrywka', date('now', 'localtime', '-2 days'), NULL, 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 days')),
  ('x3', 'Przykładowy wydatek 3', 20000, 'osoba.b@example.com', 'custom', 8000, 'transport', date('now', 'localtime', '-3 days'), NULL, 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-3 days')),
  ('x4', 'Przykładowy wydatek 4', 4000, 'osoba.a@example.com', 'full', NULL, 'inne', date('now', 'localtime', '-5 days'), NULL, 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-5 days')),
  ('x5', 'Przykładowa opłata 1', 100000, 'osoba.a@example.com', 'half', NULL, 'rachunki', date('now', 'localtime', 'start of month'), 'r1', 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'start of month')),
  ('x6', 'Oddanie', 50000, 'osoba.b@example.com', 'settle', NULL, 'inne', date('now', 'localtime', 'start of month', '+1 days'), NULL, 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'start of month', '+1 days'));

INSERT INTO recurring_expenses (id, title, amount, paid_by, split, share, category, rule, next_date, active, created_by, created_at) VALUES
  ('r1', 'Przykładowa opłata 1', 100000, 'osoba.a@example.com', 'half', NULL, 'rachunki', 'monthly:1', date('now', 'localtime', 'start of month', '+1 months'), 1, 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-90 days')),
  ('r2', 'Przykładowa opłata 2', 5000, 'osoba.b@example.com', 'half', NULL, 'rachunki', 'monthly:15', date('now', 'localtime', '+3 days'), 1, 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-90 days')),
  ('r3', 'Przykładowa opłata 3', 3000, 'osoba.a@example.com', 'full', NULL, 'inne', 'monthly:5', date('now', 'localtime', '+24 days'), 0, 'osoba.a@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-90 days'));

-- A note for the kitchen panel: a line of text and a drawing (strokes on the 600x400 grid).
INSERT INTO notes (id, text, drawing, created_by, created_at) VALUES
  ('n1', 'Przykładowa karteczka z rysunkiem', '{"s":[{"c":"#1E88E5","w":10,"p":[300,90,326,164,405,166,343,214,365,289,300,245,235,289,257,214,195,166,274,164,300,90]}]}', 'osoba.b@example.com', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-40 minutes'));

UPDATE meta SET value = CAST(value AS INTEGER) + 1 WHERE key = 'version';
