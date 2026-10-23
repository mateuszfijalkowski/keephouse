// Who is asking. In production Cloudflare Access sits in front of the app and adds a signed JWT
// (Cf-Access-Jwt-Assertion); it is verified here against the team's public keys, and the email must also be on
// ALLOWED_EMAILS, so a misconfigured Access policy alone cannot let anyone in. On localhost without
// ACCESS_TEAM_DOMAIN the request acts as the first allowed email, or as ?as=<email> to try the app as the other
// person; anywhere else without it, nobody gets in.

let cachedKeys = null;
let cachedAt = 0;

export function allowedEmails(env) {
  return (env.ALLOWED_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
}

export async function currentUser(request, env) {
  const allowed = allowedEmails(env);
  if (!env.ACCESS_TEAM_DOMAIN) {
    // Development only: a deployed copy without Access configured lets nobody in, rather than everyone as the owner.
    const url = new URL(request.url);
    if (!['localhost', '127.0.0.1'].includes(url.hostname)) return null;
    const as = url.searchParams.get('as');
    return (as || allowed[0] || 'dev@localhost').toLowerCase();
  }
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return null;
  const claims = await verifyAccessJwt(token, env);
  const email = claims && typeof claims.email === 'string' ? claims.email.toLowerCase() : null;
  return email && allowed.includes(email) ? email : null;
}

function b64urlBytes(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function teamKeys(env) {
  if (cachedKeys && Date.now() - cachedAt < 3600_000) return cachedKeys;
  const res = await fetch(`https://${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error('Access certs unavailable');
  cachedKeys = (await res.json()).keys || [];
  cachedAt = Date.now();
  return cachedKeys;
}

async function verifyAccessJwt(token, env) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let header, payload;
  try {
    header = JSON.parse(new TextDecoder().decode(b64urlBytes(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(b64urlBytes(parts[1])));
  } catch {
    return null;
  }
  if (header.alg !== 'RS256') return null;
  const jwk = (await teamKeys(env)).find((k) => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!ok) return null;
  const now = Math.floor(Date.now() / 1000);
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (payload.exp && payload.exp < now) return null;
  if (!aud.includes(env.ACCESS_AUD)) return null;
  if (payload.iss !== `https://${env.ACCESS_TEAM_DOMAIN}`) return null;
  return payload;
}
