// Screenshots of the app as an iPhone renders it (390x844 CSS px, 3x, mobile viewport), through headless Edge and the
// DevTools protocol: plain --window-size screenshots ignore the mobile viewport and Windows display scaling.
//   node design/shot.mjs http://localhost:8788/#zakupy design/shots/zakupy.png [width] [height]
// Optional env: SCALE (device pixel ratio, default 3), TZ_OVERRIDE (an IANA time zone, e.g. to catch the panel's night
// screen in daytime), WAIT (ms before the shot), EVAL (JavaScript to run in the page first), SCHEME (light/dark).
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, out, width = '390', height = '844'] = process.argv.slice(2);
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const port = 9300 + Math.floor(Math.random() * 500);
const browser = spawn(EDGE, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${port}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'keephouse-shot-'))}`, 'about:blank'], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch { await sleep(200); }
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0;
const pending = new Map();
ws.addEventListener('message', (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); }
});
const send = (method, params = {}) => new Promise((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });

await send('Emulation.setDeviceMetricsOverride', { width: Number(width), height: Number(height), deviceScaleFactor: Number(process.env.SCALE || 3), mobile: true });
if (process.env.TZ_OVERRIDE) await send('Emulation.setTimezoneOverride', { timezoneId: process.env.TZ_OVERRIDE });
await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: process.env.SCHEME || 'dark' }] });
await send('Page.enable');
await send('Page.navigate', { url });
await sleep(Number(process.env.WAIT || 2500));
if (process.env.EVAL) await send('Runtime.evaluate', { expression: process.env.EVAL, awaitPromise: true });
if (process.env.EVAL) await sleep(1200);
const overflow = await send('Runtime.evaluate', { expression: 'document.documentElement.scrollWidth + "x" + innerWidth', returnByValue: true });
const shot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(out, Buffer.from(shot.data, 'base64'));
console.log(`${out}  scrollWidth x innerWidth = ${overflow.result.value}`);
ws.close();
browser.kill();
process.exit(0);
