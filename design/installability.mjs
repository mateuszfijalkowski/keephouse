// Asks Chrome on the tablet (via `adb forward tcp:9333 localabstract:chrome_devtools_remote`) why a page is or isn't
// installable as an app: the manifest Chrome actually got, its parse errors, and the installability errors.
//   node design/installability.mjs [urlPart]
const part = process.argv[2] || '/panel';
const tabs = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const tab = tabs.find((t) => t.type === 'page' && t.url.includes(part));
if (!tab) { console.log('no tab with', part, tabs.map((t) => t.url)); process.exit(1); }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0;
const pending = new Map();
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } });
const send = (method, params = {}) => new Promise((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
console.log('tab:', tab.url);
const man = await send('Page.getAppManifest');
console.log('manifest url:', man.result?.url, '| errors:', JSON.stringify(man.result?.errors), '| data:', (man.result?.data || '').slice(0, 160));
const inst = await send('Page.getInstallabilityErrors');
console.log('installability:', JSON.stringify(inst.result || inst.error));
ws.close();
process.exit(0);
