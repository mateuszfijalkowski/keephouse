// The whole JSON API for Keephouse. context.data.user (set by _middleware.js) is the signed-in email.
import { allowedEmails } from '../../lib/auth.js';
import { DATE_RE, TIME_RE, addDays, nextDue, today, validRule } from '../../lib/dates.js';
import { notifyPartner, notifyShoppingDebounced, prefs, pushConfigured, sendTo } from '../../lib/push.js';
import { materializeRecurring } from '../../lib/recurring.js';
import { departures } from '../../lib/zkm.js';

const CATEGORIES = ['jedzenie', 'dom', 'rachunki', 'transport', 'rozrywka', 'zdrowie', 'prezenty', 'inne'];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();

function text(v, max, field, required = true) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) throw new HttpError(400, `${field}: wymagane`);
  if (s.length > max) throw new HttpError(400, `${field}: za długie`);
  return s;
}

function date(v, field = 'data') {
  if (typeof v !== 'string' || !DATE_RE.test(v)) throw new HttpError(400, `${field}: zły format`);
  return v;
}

function time(v, field) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'string' || !TIME_RE.test(v)) throw new HttpError(400, `${field}: zły format`);
  return v;
}

async function people(env) {
  const rows = (await env.DB.prepare('SELECT email, name, color FROM people').all()).results;
  const known = new Map(rows.map((r) => [r.email, r]));
  // Everyone allowed shows up, named by the start of their address until they pick a name in Settings.
  return allowedEmails(env).map((email, i) => known.get(email)
    || { email, name: email.split('@')[0], color: i === 0 ? '#5B8DEF' : '#E8618C' });
}

function who(v, list) {
  if (v === undefined || v === null || v === 'oboje') return 'oboje';
  if (list.some((p) => p.email === v)) return v;
  throw new HttpError(400, 'osoba: nieznana');
}

// Every write goes in one batch with the version bump, so a polling client sees all of it or none of it.
async function write(env, ...stmts) {
  await env.DB.batch([...stmts, env.DB.prepare("UPDATE meta SET value = CAST(value AS INTEGER) + 1 WHERE key = 'version'")]);
}

async function version(env) {
  return Number((await env.DB.prepare("SELECT value FROM meta WHERE key = 'version'").first()).value);
}

/** What the person who did not pay owes for one expense, in grosze. */
const owedBy = (e) => (e.split === 'half' ? Math.round(e.amount / 2) : e.split === 'custom' ? e.share : e.amount);

/** Net balance from `me`'s point of view, in grosze: positive = the other person owes me. */
function balance(expenses, me) {
  let net = 0;
  for (const e of expenses) net += e.paid_by === me ? owedBy(e) : -owedBy(e);
  return net;
}

const toGrosze = (v, field) => {
  const g = Math.round(Number(String(v ?? '').replace(/\s/g, '').replace(',', '.')) * 100);
  if (!Number.isFinite(g) || g < 0 || g > 100_000_000) throw new HttpError(400, `${field}: zła kwota`);
  return g;
};

/**
 * The money fields shared by expenses and recurring expenses. split 'custom' takes `share`: the amount, in złoty, that
 * the person who did not pay owes (their part of the bill).
 */
function moneyFields(body, ppl, splits) {
  const amount = toGrosze(body.amount, 'kwota');
  if (amount <= 0) throw new HttpError(400, 'kwota: musi być większa od zera');
  if (!ppl.some((p) => p.email === body.paid_by)) throw new HttpError(400, 'kto zapłacił: nieznany');
  if (!splits.includes(body.split)) throw new HttpError(400, 'podział: zły');
  let share = null;
  if (body.split === 'custom') {
    // An empty field must not silently mean "owes nothing".
    if (String(body.share ?? '').trim() === '') throw new HttpError(400, 'część drugiej osoby: wpisz kwotę');
    share = toGrosze(body.share, 'część');
    if (share > amount) throw new HttpError(400, 'część drugiej osoby: większa niż cała kwota');
  }
  const category = CATEGORIES.includes(body.category) ? body.category : 'inne';
  return { amount, paid_by: body.paid_by, split: body.split, share, category };
}

/**
 * What the kitchen panel shows in its top-right corner, from the deployment's vars: the weather needs WEATHER_LAT and
 * WEATHER_LON, the bus departures ZKM_STOP_ID (ZKM Gdynia; ZKM_STOP_NAME is the label). Either one left out is hidden.
 */
function panelConfig(env) {
  const lat = Number(env.WEATHER_LAT), lon = Number(env.WEATHER_LON);
  const hasWeather = env.WEATHER_LAT && env.WEATHER_LON && Number.isFinite(lat) && Number.isFinite(lon);
  return {
    weather: hasWeather ? { lat, lon } : null,
    stop: env.ZKM_STOP_ID ? { name: env.ZKM_STOP_NAME || '' } : null,
  };
}

async function state(env, user, url) {
  const t = today();
  const from = DATE_RE.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : addDays(t, -7);
  const to = DATE_RE.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : addDays(t, 42);
  // Recurring expenses due today or earlier are booked before anything is read (the cron Worker does it each
  // morning too; whichever comes first adds them, the other finds nothing to do).
  await materializeRecurring(env, t);
  // Suggestions under the shopping field: only what was put on the list in the last 14 days.
  const fortnight = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const [v, list, shopping, meals, events, chores, allExpenses, recurring, notes, history, dishes] = await Promise.all([
    version(env),
    people(env),
    env.DB.prepare('SELECT * FROM shopping ORDER BY done, created_at DESC').all(),
    env.DB.prepare('SELECT * FROM meals WHERE date BETWEEN ? AND ? ORDER BY date').bind(from, to).all(),
    env.DB.prepare('SELECT * FROM events WHERE date BETWEEN ? AND ? ORDER BY date, time IS NOT NULL, time').bind(from, to).all(),
    env.DB.prepare('SELECT * FROM chores ORDER BY due, title').all(),
    env.DB.prepare('SELECT * FROM expenses ORDER BY date DESC, created_at DESC').all(),
    env.DB.prepare('SELECT * FROM recurring_expenses ORDER BY active DESC, next_date').all(),
    env.DB.prepare('SELECT * FROM notes ORDER BY created_at DESC').all(),
    env.DB.prepare('SELECT name FROM shopping_history WHERE last_added >= ? ORDER BY count DESC, last_added DESC LIMIT 60').bind(fortnight).all(),
    // Dinners cooked before, newest version of each: suggestions with their ingredients, and "Dawno nie było".
    env.DB.prepare('SELECT title, ingredients, date AS last, (SELECT count(*) FROM meals WHERE lower(title) = lower(m.title)) AS times FROM meals m WHERE date = (SELECT max(date) FROM meals WHERE lower(title) = lower(m.title)) ORDER BY date DESC LIMIT 80').all(),
  ]);
  const expenses = allExpenses.results;
  return {
    push: { key: pushConfigured(env) ? env.VAPID_PUBLIC_KEY : null, prefs: await prefs(env, user) },
    version: v,
    today: t,
    me: user,
    people: list,
    shopping: shopping.results,
    meals: meals.results,
    events: events.results,
    chores: chores.results,
    expenses: expenses.slice(0, 200),
    recurring: recurring.results,
    notes: notes.results,
    history: history.results.map((r) => r.name),   // most bought first, for one-tap adding
    dishes: dishes.results,
    balance: balance(expenses, user),
    categories: CATEGORIES,
    panel: panelConfig(env),
  };
}

async function shoppingAdd(env, user, body) {
  const names = Array.isArray(body.names) ? body.names : [body.name];
  const qty = text(body.qty ?? '', 40, 'ilość', false);
  const items = names.map((n) => text(n, 80, 'nazwa')).filter(Boolean).slice(0, 50);
  if (!items.length) throw new HttpError(400, 'nazwa: wymagane');
  // Skip what is already on the list and not bought yet (case-insensitive), so meal ingredients don't double up.
  const open = new Set((await env.DB.prepare('SELECT lower(name) AS n FROM shopping WHERE done = 0').all()).results.map((r) => r.n));
  const fresh = [...new Set(items.map((s) => s.toLowerCase()))].filter((n) => !open.has(n))
    .map((lower) => items.find((s) => s.toLowerCase() === lower));
  if (!fresh.length) return { added: 0 };
  const addedAt = now();
  await write(env, ...fresh.flatMap((name) => [
    env.DB.prepare('INSERT INTO shopping (id, name, qty, created_by, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(id(), name, names.length === 1 ? qty : '', user, addedAt),
    env.DB.prepare('INSERT INTO shopping_history (key, name, count, last_added) VALUES (?, ?, 1, ?) ON CONFLICT(key) DO UPDATE SET name = excluded.name, count = count + 1, last_added = excluded.last_added')
      .bind(name.toLowerCase(), name, addedAt),
  ]));
  return { added: fresh.length, addedAt };
}

// A note's drawing as sent by the phone: strokes on a 600x400 grid. Only colours, widths and whole-number points inside
// the grid survive, so the panel can draw it as SVG without trusting the text.
function drawing(v) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string' || v.length > 120_000) throw new HttpError(400, 'rysunek: za duży');
  let d;
  try { d = JSON.parse(v); } catch { throw new HttpError(400, 'rysunek: zły format'); }
  if (!d || !Array.isArray(d.s) || d.s.length > 500) throw new HttpError(400, 'rysunek: zły format');
  let points = 0;
  const strokes = d.s.map((st) => {
    const p = Array.isArray(st?.p) ? st.p : [];
    points += p.length / 2;
    const ok = /^#[0-9a-fA-F]{6}$/.test(st?.c) && Number.isInteger(st?.w) && st.w >= 1 && st.w <= 60
      && p.length >= 2 && p.length % 2 === 0 && p.every((n, i) => Number.isInteger(n) && n >= 0 && n <= (i % 2 ? 400 : 600));
    if (!ok) throw new HttpError(400, 'rysunek: zły format');
    return { c: st.c, w: st.w, p };
  });
  if (points > 30_000) throw new HttpError(400, 'rysunek: za duży');
  return strokes.length ? JSON.stringify({ s: strokes }) : null;
}

const plDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('pl-PL', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric' });
const zl = (gr) => (gr / 100).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' zł';

// bg(promise): work that may finish after the response is sent (notifications), via context.waitUntil.
async function route(request, env, user, path, bg) {
  const method = request.method;
  const url = new URL(request.url);
  const body = ['POST', 'PUT', 'PATCH'].includes(method) ? await request.json().catch(() => ({})) : {};
  const [res, rid, action] = path;
  const list = () => people(env);

  if (res === 'version' && method === 'GET') return { version: await version(env) };
  if (res === 'state' && method === 'GET') return state(env, user, url);

  if (res === 'people' && rid === 'me' && method === 'PUT') {
    const name = text(body.name, 30, 'imię');
    const color = /^#[0-9a-fA-F]{6}$/.test(body.color || '') ? body.color : '#5B8DEF';
    await write(env, env.DB.prepare('INSERT INTO people (email, name, color) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET name = excluded.name, color = excluded.color').bind(user, name, color));
    return { ok: true };
  }

  if (res === 'push') {
    if (rid === 'subscribe' && method === 'POST') {
      const s = body.subscription || {};
      const endpoint = typeof s.endpoint === 'string' && s.endpoint.startsWith('https://') ? s.endpoint : null;
      if (!endpoint || endpoint.length > 1000 || !s.keys?.p256dh || !s.keys?.auth) throw new HttpError(400, 'zła subskrypcja');
      await env.DB.prepare('INSERT INTO push_subscriptions (endpoint, email, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET email = excluded.email, p256dh = excluded.p256dh, auth = excluded.auth')
        .bind(endpoint, user, String(s.keys.p256dh), String(s.keys.auth), now()).run();
      return { ok: true };
    }
    if (rid === 'unsubscribe' && method === 'POST') {
      await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND email = ?').bind(String(body.endpoint || ''), user).run();
      return { ok: true };
    }
    if (rid === 'prefs' && method === 'PUT') {
      await env.DB.prepare('INSERT INTO push_prefs (email, changes, morning) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET changes = excluded.changes, morning = excluded.morning')
        .bind(user, body.changes ? 1 : 0, body.morning ? 1 : 0).run();
      return { ok: true };
    }
    if (rid === 'test' && method === 'POST') {
      const sent = await sendTo(env, user, { title: 'Keephouse', body: 'Powiadomienia działają ✓', tab: 'zakupy', tag: 'test' });
      if (!sent) throw new HttpError(400, 'Żaden telefon nie przyjął powiadomienia – włącz je ponownie.');
      return { sent };
    }
  }

  if (res === 'shopping') {
    if (!rid && method === 'POST') {
      const result = await shoppingAdd(env, user, body);
      if (result.added) bg(notifyShoppingDebounced(env, user, result.addedAt));
      return { added: result.added };
    }
    if (rid === 'history' && method === 'GET') {
      // Everything ever put on the list, for "Więcej" (the field's suggestions keep to the last 14 days).
      const rows = (await env.DB.prepare('SELECT name FROM shopping_history ORDER BY name').all()).results;
      return { names: rows.map((r) => r.name) };
    }
    if (rid === 'clear-done' && method === 'POST') {
      await write(env, env.DB.prepare('DELETE FROM shopping WHERE done = 1'));
      return { ok: true };
    }
    if (rid && method === 'PATCH') {
      const sets = [];
      const args = [];
      if (body.done !== undefined) { sets.push('done = ?', 'done_at = ?'); args.push(body.done ? 1 : 0, body.done ? now() : null); }
      if (body.name !== undefined) { sets.push('name = ?'); args.push(text(body.name, 80, 'nazwa')); }
      if (body.qty !== undefined) { sets.push('qty = ?'); args.push(text(body.qty, 40, 'ilość', false)); }
      if (!sets.length) throw new HttpError(400, 'nic do zmiany');
      await write(env, env.DB.prepare(`UPDATE shopping SET ${sets.join(', ')} WHERE id = ?`).bind(...args, rid));
      return { ok: true };
    }
    if (rid && method === 'DELETE') {
      await write(env, env.DB.prepare('DELETE FROM shopping WHERE id = ?').bind(rid));
      return { ok: true };
    }
  }

  if (res === 'meals') {
    if (rid && action === 'to-shopping' && method === 'POST') {
      const meal = await env.DB.prepare('SELECT ingredients FROM meals WHERE date = ?').bind(date(rid)).first();
      const names = (meal?.ingredients || '').split('\n').map((s) => s.trim()).filter(Boolean);
      if (!names.length) return { added: 0 };
      return shoppingAdd(env, user, { names });
    }
    if (rid && method === 'PUT') {
      const d = date(rid);
      const title = text(body.title, 80, 'danie');
      const ingredients = text(body.ingredients ?? '', 2000, 'składniki', false);
      const note = text(body.note ?? '', 300, 'notatka', false);
      await write(env, env.DB.prepare('INSERT INTO meals (date, title, ingredients, note, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(date) DO UPDATE SET title = excluded.title, ingredients = excluded.ingredients, note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at')
        .bind(d, title, ingredients, note, user, now()));
      return { ok: true };
    }
    if (rid && method === 'DELETE') {
      await write(env, env.DB.prepare('DELETE FROM meals WHERE date = ?').bind(date(rid)));
      return { ok: true };
    }
  }

  if (res === 'events') {
    const fields = async () => {
      const t = time(body.time, 'godzina');
      const e = t ? time(body.end_time, 'koniec') : null;
      if (e && e <= t) throw new HttpError(400, 'koniec: przed początkiem');
      return [text(body.title, 100, 'tytuł'), date(body.date), t, e, who(body.who, await list()), text(body.note ?? '', 500, 'notatka', false)];
    };
    if (!rid && method === 'POST') {
      const f = await fields();
      await write(env, env.DB.prepare('INSERT INTO events (id, title, date, time, end_time, who, note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id(), ...f, user, now()));
      const [title, d, t] = f;
      bg(notifyPartner(env, user, (name) => ({
        title: 'Nowe w kalendarzu', body: `${name}: ${title} – ${plDate(d)}${t ? `, ${t}` : ''}`, tab: 'kalendarz',
      })));
      return { ok: true };
    }
    if (rid && method === 'PATCH') {
      await write(env, env.DB.prepare('UPDATE events SET title = ?, date = ?, time = ?, end_time = ?, who = ?, note = ? WHERE id = ?').bind(...(await fields()), rid));
      return { ok: true };
    }
    if (rid && method === 'DELETE') {
      await write(env, env.DB.prepare('DELETE FROM events WHERE id = ?').bind(rid));
      return { ok: true };
    }
  }

  if (res === 'chores') {
    const fields = async () => {
      const rule = typeof body.rule === 'string' && validRule(body.rule) ? body.rule : null;
      if (!rule) throw new HttpError(400, 'powtarzanie: złe');
      return [text(body.title, 100, 'zadanie'), who(body.who, await list()), rule, date(body.due, 'termin')];
    };
    if (!rid && method === 'POST') {
      await write(env, env.DB.prepare('INSERT INTO chores (id, title, who, rule, due, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(id(), ...(await fields()), user, now()));
      return { ok: true };
    }
    if (rid && action === 'done' && method === 'POST') {
      const chore = await env.DB.prepare('SELECT rule, due FROM chores WHERE id = ?').bind(rid).first();
      if (!chore) throw new HttpError(404, 'nie ma takiego zadania');
      // A late chore moves on from today, an early one from its own due date, so doing it early doesn't skip a turn.
      const t = today();
      const next = nextDue(chore.rule, chore.due > t ? chore.due : t);
      if (!next) await write(env, env.DB.prepare('DELETE FROM chores WHERE id = ?').bind(rid));
      else await write(env, env.DB.prepare('UPDATE chores SET due = ?, last_done_at = ?, last_done_by = ? WHERE id = ?').bind(next, now(), user, rid));
      return { ok: true, next };
    }
    if (rid && method === 'PATCH') {
      await write(env, env.DB.prepare('UPDATE chores SET title = ?, who = ?, rule = ?, due = ? WHERE id = ?').bind(...(await fields()), rid));
      return { ok: true };
    }
    if (rid && method === 'DELETE') {
      await write(env, env.DB.prepare('DELETE FROM chores WHERE id = ?').bind(rid));
      return { ok: true };
    }
  }

  if (res === 'expenses') {
    const fields = async () => {
      const m = moneyFields(body, await list(), ['half', 'full', 'settle', 'custom']);
      const title = m.split === 'settle' ? text(body.title || 'Oddanie', 80, 'opis') : text(body.title, 80, 'opis');
      return { title, ...m, date: date(body.date) };
    };
    if (!rid && method === 'POST') {
      const f = await fields();
      await write(env, env.DB.prepare('INSERT INTO expenses (id, title, amount, paid_by, split, share, category, date, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id(), f.title, f.amount, f.paid_by, f.split, f.share, f.category, f.date, user, now()));
      const splitText = (name) => (f.split === 'half' ? 'po połowie'
        : f.split === 'custom' ? `${f.paid_by === user ? 'Twoja część' : `część: ${name}`} ${zl(f.share)}`
        : f.paid_by === user ? 'całość za Ciebie' : `całość za: ${name}`);
      bg(notifyPartner(env, user, (name) => ({
        title: f.split === 'settle' ? 'Rozliczenie' : 'Nowy wydatek',
        body: f.split === 'settle' ? `${name}: oddanie ${zl(f.amount)}` : `${name}: ${f.title} – ${zl(f.amount)} (${splitText(name)})`,
        tab: 'rozliczenia',
      })));
      return { ok: true };
    }
    if (rid && method === 'PATCH') {
      const f = await fields();
      await write(env, env.DB.prepare('UPDATE expenses SET title = ?, amount = ?, paid_by = ?, split = ?, share = ?, category = ?, date = ? WHERE id = ?')
        .bind(f.title, f.amount, f.paid_by, f.split, f.share, f.category, f.date, rid));
      return { ok: true };
    }
    if (rid && method === 'DELETE') {
      await write(env, env.DB.prepare('DELETE FROM expenses WHERE id = ?').bind(rid));
      return { ok: true };
    }
  }

  if (res === 'recurring') {
    const fields = async () => {
      const m = moneyFields(body, await list(), ['half', 'full', 'custom']);
      const rule = typeof body.rule === 'string' && validRule(body.rule) && body.rule !== 'once' ? body.rule : null;
      if (!rule) throw new HttpError(400, 'powtarzanie: złe');
      return { title: text(body.title, 80, 'opis'), ...m, rule, next_date: date(body.next_date, 'najbliższa data'), active: body.active === false ? 0 : 1 };
    };
    if (!rid && method === 'POST') {
      const f = await fields();
      await write(env, env.DB.prepare('INSERT INTO recurring_expenses (id, title, amount, paid_by, split, share, category, rule, next_date, active, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id(), f.title, f.amount, f.paid_by, f.split, f.share, f.category, f.rule, f.next_date, f.active, user, now()));
      await materializeRecurring(env, today());   // one starting today (or earlier) is booked at once
      return { ok: true };
    }
    if (rid && method === 'PATCH') {
      const f = await fields();
      await write(env, env.DB.prepare('UPDATE recurring_expenses SET title = ?, amount = ?, paid_by = ?, split = ?, share = ?, category = ?, rule = ?, next_date = ?, active = ? WHERE id = ?')
        .bind(f.title, f.amount, f.paid_by, f.split, f.share, f.category, f.rule, f.next_date, f.active, rid));
      await materializeRecurring(env, today());
      return { ok: true };
    }
    if (rid && method === 'DELETE') {
      // Already booked occurrences stay in the expenses: they happened. Only future ones stop.
      await write(env, env.DB.prepare('DELETE FROM recurring_expenses WHERE id = ?').bind(rid));
      return { ok: true };
    }
  }

  if (res === 'notes') {
    if (!rid && method === 'POST') {
      const note = text(body.text ?? '', 140, 'karteczka', false);
      const drawn = drawing(body.drawing);
      if (!note && !drawn) throw new HttpError(400, 'karteczka: napisz albo narysuj coś');
      await write(env, env.DB.prepare('INSERT INTO notes (id, text, drawing, created_by, created_at) VALUES (?, ?, ?, ?, ?)').bind(id(), note, drawn, user, now()));
      bg(notifyPartner(env, user, (name) => ({ title: 'Karteczka na lodówce', body: `${name}: ${note || 'rysunek 🖍'}`, tab: '' })));
      return { ok: true };
    }
    if (rid && method === 'DELETE') {
      await write(env, env.DB.prepare('DELETE FROM notes WHERE id = ?').bind(rid));
      return { ok: true };
    }
  }

  if (res === 'departures' && method === 'GET') {
    if (!env.ZKM_STOP_ID) return { departures: [] };
    try {
      return { departures: await departures(env.ZKM_STOP_ID) };
    } catch (e) {
      console.error('zkm', e);
      throw new HttpError(502, 'ZKM: brak danych o odjazdach');
    }
  }

  if (res === 'calendar-link' && method === 'GET') {
    const token = (await env.DB.prepare("SELECT value FROM meta WHERE key = 'ics_token'").first()).value;
    return { url: `${url.origin}/cal/${token}.ics` };
  }

  throw new HttpError(404, 'nie znaleziono');
}

export async function onRequest(context) {
  try {
    const bg = (p) => context.waitUntil(Promise.resolve(p).catch((e) => console.error('background', e)));
    const result = await route(context.request, context.env, context.data.user, context.params.path || [], bg);
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: 'błąd serwera' }, { status: 500 });
  }
}
