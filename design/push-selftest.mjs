// Self-test of the push encryption with our real VAPID keys, no phone needed: makes a browser-like subscription
// (P-256 key + auth secret), builds the encrypted payload with the library, decrypts it again as a browser would
// (RFC 8291 aes128gcm) and checks the VAPID JWT signature. Run: node design/push-selftest.mjs
import { readFileSync } from 'node:fs';
import { buildPushPayload } from '@block65/webcrypto-web-push';

const keys = JSON.parse(readFileSync('.secrets/vapid.json', 'utf8'));
const b64url = (b) => Buffer.from(b).toString('base64url');
const fromB64url = (s) => new Uint8Array(Buffer.from(s, 'base64url'));
const subtle = crypto.subtle;

// The "browser": an ECDH key pair and a 16-byte auth secret, as PushManager.subscribe() would create.
const ua = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
const uaPublic = new Uint8Array(await subtle.exportKey('raw', ua.publicKey));
const auth = crypto.getRandomValues(new Uint8Array(16));
const subscription = { endpoint: 'https://web.push.apple.com/selftest', expirationTime: null, keys: { p256dh: b64url(uaPublic), auth: b64url(auth) } };

const message = { title: 'Keephouse', body: 'Zażółć gęślą jaźń', tab: 'zakupy' };
const payload = await buildPushPayload({ data: message, options: { ttl: 60 } }, subscription, {
  subject: 'mailto:you@example.com', publicKey: keys.publicKey, privateKey: keys.privateKey,
});

// --- decrypt (RFC 8291 / RFC 8188) ---
const body = payload.body;
const salt = body.slice(0, 16);
const rs = new DataView(body.buffer, body.byteOffset).getUint32(16);
const idlen = body[20];
const asPublic = body.slice(21, 21 + idlen);
const ciphertext = body.slice(21 + idlen);
const asKey = await subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
const ecdh = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256));
const hkdf = async (saltBytes, ikm, info, len) => {
  const k = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: saltBytes, info }, k, len * 8));
};
const enc = new TextEncoder();
const keyInfo = new Uint8Array([...enc.encode('WebPush: info\0'), ...uaPublic, ...asPublic]);
const ikm = await hkdf(auth, ecdh, keyInfo, 32);
const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
const aes = await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aes, ciphertext));
let end = plain.length - 1;
while (plain[end] === 0) end--;                // strip padding; the delimiter is 0x02 for the last record
const text = new TextDecoder().decode(plain.slice(0, end));
const decoded = JSON.parse(text);

// --- VAPID ---
const auth_h = payload.headers.authorization;
const [, jwt, k] = auth_h.match(/^vapid t=([^,]+), k=(.+)$/);
const [h, p, sig] = jwt.split('.');
const pub = await subtle.importKey('raw', fromB64url(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
const sigOk = await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, fromB64url(sig), enc.encode(`${h}.${p}`));
const claims = JSON.parse(Buffer.from(p, 'base64url').toString());

console.log('record size', rs, '| body bytes', body.length, '| content-encoding', payload.headers['content-encoding']);
console.log('decrypted ok:', JSON.stringify(decoded) === JSON.stringify(message), decoded);
console.log('vapid signature ok:', sigOk, '| aud', claims.aud, '| sub', claims.sub, '| key matches config:', k === keys.publicKey);
