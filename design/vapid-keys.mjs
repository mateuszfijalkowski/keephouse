// Generates a VAPID key pair for push notifications into .secrets/vapid.json (never committed or printed) and prints
// only the public key. Run once: node design/vapid-keys.mjs
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';

const file = '.secrets/vapid.json';
if (existsSync(file)) {
  console.error(`${file} already exists - delete it first to make new keys (every phone then has to enable notifications again).`);
  process.exit(1);
}
const b64url = (buf) => Buffer.from(buf).toString('base64url');
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
const raw = await crypto.subtle.exportKey('raw', pair.publicKey);    // 65-byte uncompressed point
mkdirSync('.secrets', { recursive: true });
writeFileSync(file, JSON.stringify({ publicKey: b64url(raw), privateKey: jwk.d }, null, 2));
console.log(b64url(raw));
