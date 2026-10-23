// Web Push to the phones of one person: encrypted (RFC 8291) and signed (VAPID) by @block65/webcrypto-web-push,
// sent straight to Apple's push service. Shared by the API (notifications about changes) and the cron Worker
// (the morning summary). Phones that unsubscribed (404/410) are forgotten.
import { buildPushPayload } from '@block65/webcrypto-web-push';
import { allowedEmails } from './auth.js';

function vapid(env) {
  return { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY };
}

export function pushConfigured(env) {
  return Boolean(env.VAPID_SUBJECT && env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
}

/** message: { title, body, tab, tag }. Returns how many phones accepted it. */
export async function sendTo(env, email, message, { ttl = 3600, urgency = 'normal' } = {}) {
  if (!pushConfigured(env)) return 0;
  const subs = (await env.DB.prepare('SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE email = ?').bind(email).all()).results;
  let ok = 0;
  await Promise.all(subs.map(async (s) => {
    const subscription = { endpoint: s.endpoint, expirationTime: null, keys: { p256dh: s.p256dh, auth: s.auth } };
    try {
      const payload = await buildPushPayload({ data: message, options: { ttl, urgency } }, subscription, vapid(env));
      const res = await fetch(s.endpoint, payload);
      if (res.status === 404 || res.status === 410) {
        await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(s.endpoint).run();
      } else if (res.ok) {
        ok++;
      } else {
        console.error('push failed', res.status, await res.text().catch(() => ''));
      }
    } catch (e) {
      console.error('push error', e);
    }
  }));
  return ok;
}

export async function prefs(env, email) {
  const row = await env.DB.prepare('SELECT changes, morning FROM push_prefs WHERE email = ?').bind(email).first();
  return { changes: row ? row.changes === 1 : true, morning: row ? row.morning === 1 : true };
}

export async function displayName(env, email) {
  const row = await env.DB.prepare('SELECT name FROM people WHERE email = ?').bind(email).first();
  return row?.name || email.split('@')[0];
}

/** The other allowed person, if they want notifications about changes. */
async function partnerFor(env, sender) {
  const other = allowedEmails(env).find((e) => e !== sender);
  if (!other || !(await prefs(env, other)).changes) return null;
  return other;
}

/** Tell the other person about a single change (an expense, an event). build(senderName) returns the message. */
export async function notifyPartner(env, sender, build) {
  const to = await partnerFor(env, sender);
  if (!to) return;
  const message = await build(await displayName(env, sender));
  if (message) await sendTo(env, to, message);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const SHOPPING_QUIET_MS = 15_000;

/**
 * Shopping items arrive one request at a time. Each request waits SHOPPING_QUIET_MS (inside waitUntil); only the one
 * that is still the sender's newest addition after the wait sends, listing everything they added since the last
 * shopping notification. Five items typed in a row become one notification.
 */
export async function notifyShoppingDebounced(env, sender, addedAt) {
  await sleep(SHOPPING_QUIET_MS);
  const newest = await env.DB.prepare('SELECT max(created_at) AS t FROM shopping WHERE created_by = ?').bind(sender).first();
  if (newest?.t && newest.t > addedAt) return;           // a later addition will send the summary
  const to = await partnerFor(env, sender);
  if (!to) return;
  const last = await env.DB.prepare("SELECT sent_at FROM push_throttle WHERE email = ? AND kind = 'shopping'").bind(to).first();
  const since = last?.sent_at && last.sent_at > new Date(Date.now() - 3600_000).toISOString()
    ? last.sent_at : new Date(Date.now() - 600_000).toISOString();
  const items = (await env.DB.prepare('SELECT name FROM shopping WHERE created_by = ? AND done = 0 AND created_at > ? ORDER BY created_at')
    .bind(sender, since).all()).results.map((r) => r.name);
  if (!items.length) return;
  const name = await displayName(env, sender);
  const list = items.length > 4 ? `${items.slice(0, 4).join(', ')} i ${items.length - 4} więcej` : items.join(', ');
  await env.DB.prepare("INSERT INTO push_throttle (email, kind, sent_at) VALUES (?, 'shopping', ?) ON CONFLICT(email, kind) DO UPDATE SET sent_at = excluded.sent_at")
    .bind(to, new Date().toISOString()).run();
  await sendTo(env, to, { title: 'Nowe w zakupach', body: `${name}: ${list}`, tab: 'zakupy', tag: 'zakupy' });
}
