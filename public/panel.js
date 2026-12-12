// Keephouse: the kitchen panel. Same API as the phone app; a lighter poll (15 s), the weather from Open-Meteo every 30 min,
// the screen kept on with the Wake Lock API while the panel is open, dimmed at night.
'use strict';

const $ = (s) => document.querySelector(s);
const AS = new URLSearchParams(location.search).get('as');   // local development only, as in the app
let S = null;
let monthOffset = 0;          // the month shown under the columns, in months from the current one
let lastTouch = Date.now();

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const warsawToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date());
const addDays = (s, n) => { const x = new Date(`${s}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const person = (email) => S.people.find((p) => p.email === email) || { name: String(email).split('@')[0], color: '#888' };
const dot = (email) => (email === 'oboje' ? '' : `<span class="dot" style="background:${esc(person(email).color)}" title="${esc(person(email).name)}"></span>`);const CHECK = '<span class="check"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg></span>';

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2500);
}

async function api(method, path, body) {
  const url = new URL(`/api/${path}`, location.origin);
  if (AS) url.searchParams.set('as', AS);
  const res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
  if (res.type === 'opaqueredirect') { location.reload(); throw new Error('Logowanie…'); }   // Access session expired
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Błąd ${res.status}`);
  return data;
}

// ---- render ------------------------------------------------------------------------------------------

function renderToday() {
  const t = S.today;
  const tomorrow = addDays(t, 1);
  const ev = (list) => list.map((e) => `<div class="event"><span class="t">${e.time ? esc(e.time) : 'dzień'}</span>
    <div class="grow">${esc(e.title)}${e.note ? `<div class="sub">${esc(e.note)}</div>` : ''}</div>${dot(e.who)}</div>`).join('');
  const today = S.events.filter((e) => e.date === t);
  const next = S.events.filter((e) => e.date === tomorrow);
  const meal = S.meals.find((m) => m.date === t);
  const mealNext = S.meals.find((m) => m.date === tomorrow);
  const notes = S.notes.map((n) => `<button type="button" class="note" data-note="${esc(n.id)}">${n.text ? esc(n.text) : ''}${noteSvg(n.drawing)}
    <span class="note-by">${esc(person(n.created_by).name)}</span></button>`).join('');
  $('#today').innerHTML = `${notes}${today.length ? ev(today) : '<div class="empty">Nic zaplanowanego.</div>'}
    <div class="block-title">Obiad</div>
    <div class="meal">${meal ? esc(meal.title) : '<span class="empty">nie zaplanowany</span>'}</div>
    ${mealNext ? `<div class="meal-next">Jutro: ${esc(mealNext.title)}</div>` : ''}
    ${next.length ? `<div class="block-title">Jutro</div>${ev(next)}` : ''}`;
}

function renderShopping() {
  const open = S.shopping.filter((i) => !i.done);
  $('#shopCount').textContent = open.length || '';
  $('#shopping').innerHTML = open.length ? open.map((i) => `<div class="item" data-shop="${i.id}">${CHECK}
      <div class="grow">${esc(i.name)}${i.qty ? ` <span class="sub">· ${esc(i.qty)}</span>` : ''}</div>${dot(i.created_by)}</div>`).join('')
    : '<div class="empty">Lista pusta.</div>';
}

function renderChores() {
  const t = S.today;
  const week = addDays(t, 6);
  const now = S.chores.filter((c) => c.due <= t);
  const soon = S.chores.filter((c) => c.due > t && c.due <= week);
  const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('pl-PL', { timeZone: 'UTC', weekday: 'short' });
  const row = (c) => `<div class="item" data-chore="${c.id}">${CHECK}<div class="grow">${esc(c.title)}
      <div class="sub">${c.due < t ? '<span class="late">zaległe</span>' : c.due === t ? 'dziś' : esc(day(c.due))}${c.who !== 'oboje' ? ` · ${esc(person(c.who).name)}` : ''}</div></div>${dot(c.who)}</div>`;
  $('#chores').innerHTML = `${now.length ? now.map(row).join('') : '<div class="empty">Na dziś nic.</div>'}
    ${soon.length ? `<div class="block-title">W tym tygodniu</div>${soon.map(row).join('')}` : ''}`;
}

// ---- month -------------------------------------------------------------------------------------------

const MONTHS = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
const WEEKDAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];

// The shown month and its grid of whole weeks, Monday first (five or six rows).
function monthView() {
  const [y, m] = (S ? S.today : warsawToday()).split('-').map(Number);
  const k = y * 12 + (m - 1) + monthOffset;
  const year = Math.floor(k / 12);
  const month = k % 12;
  const first = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const weekday = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;   // 0 = Monday
  const start = addDays(first, -weekday);
  const days = Math.ceil((weekday + new Date(Date.UTC(year, month + 1, 0)).getUTCDate()) / 7) * 7;
  return { year, month, first, start, days, end: addDays(start, days - 1) };
}

const colorOf = (who) => (who === 'oboje' ? 'var(--cocoa)' : esc(person(who).color));

function renderMonth() {
  const v = monthView();
  $('#monthName').innerHTML = `${MONTHS[v.month]}<small>${v.year}</small>`;
  const marks = (d) => [
    ...S.events.filter((e) => e.date === d).map((e) => `<span class="mark" style="background:${colorOf(e.who)}"></span>`),
    ...S.chores.filter((c) => c.due === d).map((c) => `<span class="ring" style="border-color:${colorOf(c.who)}"></span>`),
  ];
  let html = WEEKDAYS.map((w) => `<span class="wd">${w}</span>`).join('');
  for (let i = 0; i < v.days; i++) {
    const d = addDays(v.start, i);
    const m = marks(d);
    const cls = [d.slice(0, 7) !== v.first.slice(0, 7) && 'other', d === S.today && 'today', m.length && 'has', holidayOn(d) && 'holiday']
      .filter(Boolean).join(' ');
    html += `<button type="button" class="month-day ${cls}" data-day="${d}"><span class="n">${Number(d.slice(8))}</span>
      <span class="marks">${m.slice(0, 5).join('')}${m.length > 5 ? `+${m.length - 5}` : ''}</span></button>`;
  }
  $('#monthGrid').innerHTML = html;
}

function showDay(d) {
  const events = S.events.filter((e) => e.date === d);
  const chores = S.chores.filter((c) => c.due === d);
  const holiday = holidayOn(d);
  if (!events.length && !chores.length && !holiday) return;
  const label = new Date(`${d}T00:00:00Z`).toLocaleDateString('pl-PL', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
  $('#dayTitle').textContent = label.charAt(0).toUpperCase() + label.slice(1);
  $('#dayList').innerHTML = (holiday ? `<div class="event"><span class="t"><span class="hring"></span></span>
      <div class="grow">${esc(holiday)}<div class="sub">dzień wolny od pracy</div></div></div>` : '')
    + events.map((e) => `<div class="event"><span class="t">${e.time ? esc(e.time) : 'dzień'}</span>
      <div class="grow">${esc(e.title)}${e.note ? `<div class="sub">${esc(e.note)}</div>` : ''}</div>${dot(e.who)}</div>`).join('')
    + chores.map((c) => `<div class="event"><span class="t"><span class="ring" style="border-color:${colorOf(c.who)}"></span></span>
      <div class="grow">${esc(c.title)}<div class="sub">obowiązek${c.who !== 'oboje' ? ` · ${esc(person(c.who).name)}` : ''}</div></div></div>`).join('');
  modal($('#day'), 30_000);
}

function render() {
  if (!S) return;
  renderToday();
  renderShopping();
  renderChores();
  renderMonth();
}

// The events cover the shown month's grid as well as today and tomorrow for the "Dziś" column.
async function load() {
  const v = monthView();
  const t = S ? S.today : warsawToday();
  const from = v.start < t ? v.start : t;
  const to = v.end > addDays(t, 1) ? v.end : addDays(t, 1);
  S = await api('GET', `state?from=${from}&to=${to}`);
  render();
}

// ---- clock, weather, night ---------------------------------------------------------------------------

function tick() {
  const d = new Date();
  $('#time').textContent = d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  const weekday = d.toLocaleDateString('pl-PL', { weekday: 'long' });
  $('#date').innerHTML = `<span>${weekday.charAt(0).toUpperCase() + weekday.slice(1)}</span><span>${d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' })}</span>`;
  renderDeps();
  updateSaver(d);
  if (!S) return;
  // After midnight the columns and the month move on to the new day; another month browsed to and left there goes
  // back to the current one after two minutes.
  const back = monthOffset !== 0 && Date.now() - lastTouch > 120_000 && document.querySelectorAll('.modal:not([hidden])').length === 0;
  if (back) monthOffset = 0;
  if (back || warsawToday() !== S.today) load().catch(() => {});
}

const ICONS = {
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z"/></svg>',
  rain: '<svg viewBox="0 0 24 24"><path d="M7 15h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 15z"/><path d="M9 18l-1 2.5M13 18l-1 2.5M17 18l-1 2.5"/></svg>',
  snow: '<svg viewBox="0 0 24 24"><path d="M7 15h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 15z"/><path d="M9 19h.01M13 20h.01M17 19h.01"/></svg>',
  fog: '<svg viewBox="0 0 24 24"><path d="M4 9h16M3 13h18M5 17h14"/></svg>',
  storm: '<svg viewBox="0 0 24 24"><path d="M7 15h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 15z"/><path d="M12.5 15l-2 4h3l-2 3.5"/></svg>',
};

// WMO weather code → icon; the icon says it, so no "pochmurno" next to it.
function weatherIcon(code, day) {
  if (code <= 1) return day ? 'sun' : 'moon';
  if (code <= 3) return 'cloud';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'rain';
}

async function weather() {
  const at = S && S.panel && S.panel.weather;   // WEATHER_LAT / WEATHER_LON; none set, no weather
  if (!at) { $('#weather').innerHTML = $('#saverWeather').innerHTML = ''; return; }
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${at.lat}&longitude=${at.lon}&current=temperature_2m,weather_code,is_day&timezone=Europe%2FWarsaw`;
    const w = await (await fetch(url)).json();
    const icon = weatherIcon(w.current.weather_code, w.current.is_day === 1);
    $('#weather').innerHTML = $('#saverWeather').innerHTML = `${ICONS[icon]}<b>${Math.round(w.current.temperature_2m)}°</b>`;
  } catch { /* offline: keep the last reading */ }
}

// The next buses from ZKM_STOP_ID (ZKM's estimates, through /api/departures every 30 s). Shown as minutes from
// now, counted again on every clock tick, like the board at the stop; "<1 min" when it is about to leave.
let deps = [];

async function departures() {
  if (document.visibilityState !== 'visible' || !S || !S.panel || !S.panel.stop) return;
  $('#deps').setAttribute('aria-label', ['Najbliższe odjazdy', S.panel.stop.name].filter(Boolean).join(', '));
  try {
    deps = (await api('GET', 'departures')).departures;
    renderDeps();
  } catch { /* keep the last ones; they age out on their own */ }
}

function renderDeps() {
  if (!S || !S.panel || !S.panel.stop) { $('#deps').innerHTML = $('#saverDeps').innerHTML = ''; return; }
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const next = deps.map((x) => {
    const [h, m] = x.time.split(':').map(Number);
    let diff = h * 60 + m - nowMin;
    if (diff < -720) diff += 1440;            // after midnight
    return { ...x, diff };
  }).filter((x) => x.diff > -1).slice(0, 2);
  $('#deps').innerHTML = $('#saverDeps').innerHTML = next.length ? next.map((x) => `<div class="dep"><span class="line">${esc(x.line)}</span>
      <span class="dir">${esc(x.headsign)}</span><span class="in">${x.diff < 1 ? '&lt;1 min' : `${Math.floor(x.diff)} min`}</span></div>`).join('')
    : '<div class="dep">Brak odjazdów</div>';
}

// ---- night screen ------------------------------------------------------------------------------------

// From 22:30 to 7:00 the tablet (on all the time) shows the night screen. A tap brings the panel back, dimmed, for
// two minutes after the last touch.
const NIGHT_FROM = 22 * 60 + 30;
const NIGHT_TO = 7 * 60;
const AWAKE_MS = 120_000;

function updateSaver(d = new Date()) {
  const m = d.getHours() * 60 + d.getMinutes();
  const night = m >= NIGHT_FROM || m < NIGHT_TO;
  document.body.classList.toggle('night', night);
  const show = night && Date.now() - lastTouch > AWAKE_MS && !document.querySelector('.modal:not([hidden])');
  $('#saver').hidden = !show;
  if (!show) return;
  $('#saverTime').textContent = d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  const date = d.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#saverDate').textContent = date.charAt(0).toUpperCase() + date.slice(1);
  const k = d.getMinutes();
  $('#saverBody').style.transform = `translate(${((k % 7) - 3) * 6}px, ${((k % 5) - 2) * 6}px)`;
}

// The tap wakes the panel; stopping it here keeps it from also ticking whatever lies under the night screen.
$('#saver').addEventListener('click', (e) => {
  e.stopPropagation();
  lastTouch = Date.now();
  updateSaver();
  keepAwake();
});

// Keeps the screen on while the panel is in front; Android drops the lock when the page is hidden, so it is taken
// again on every return.
let wakeLock = null;
async function keepAwake() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible' && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch { /* not allowed now: the system timeout applies */ }
}

// ---- input -------------------------------------------------------------------------------------------

// Shows a dialog; resolves true for its "yes" button, false for "no", a tap outside the box, or `ms` without an answer.
function modal(box, ms) {
  box.hidden = false;
  return new Promise((resolve) => {
    const close = (answer) => {
      clearTimeout(timer);
      box.removeEventListener('click', onClick);
      box.hidden = true;
      resolve(answer);
    };
    const onClick = (e) => {
      const b = e.target.closest('[data-answer]');
      if (b) close(b.dataset.answer === 'yes');
      else if (e.target === box) close(false);
    };
    const timer = setTimeout(() => close(false), ms);
    box.addEventListener('click', onClick);
  });
}

function confirmDone(title) {
  $('#confirmTitle').textContent = title;
  return modal($('#confirm'), 20_000);
}

// A note shown large, with "Zdejmij" to take it down.
async function showNote(id) {
  const n = S.notes.find((x) => x.id === id);
  if (!n) return;
  $('#noteFrom').textContent = `Karteczka od: ${person(n.created_by).name}`;
  $('#noteBody').innerHTML = `${n.text ? `<div>${esc(n.text)}</div>` : ''}${noteSvg(n.drawing)}`;
  if (!(await modal($('#noteModal'), 30_000))) return;
  try {
    await api('DELETE', `notes/${n.id}`);
    toast('Zdjęto karteczkę');
    await load();
  } catch (err) {
    toast(err.message);
  }
}

function browseMonth(step) {
  monthOffset = step === 0 ? 0 : monthOffset + step;
  if (S) renderMonth();                      // the grid at once with what is loaded, then the month's events
  load().catch((err) => toast(err.message));
}

$('#monthPrev').addEventListener('click', () => browseMonth(-1));
$('#monthNext').addEventListener('click', () => browseMonth(1));
$('#monthName').addEventListener('click', () => browseMonth(0));
$('#monthGrid').addEventListener('click', (e) => {
  const day = e.target.closest('[data-day]');
  if (day && S) showDay(day.dataset.day);
});
document.addEventListener('pointerdown', () => { lastTouch = Date.now(); });

document.addEventListener('click', async (e) => {
  const note = e.target.closest('[data-note]');
  if (note) { showNote(note.dataset.note); return; }
  const shop = e.target.closest('[data-shop]');
  const chore = e.target.closest('[data-chore]');
  const row = shop || chore;
  if (!row || row.classList.contains('busy')) return;
  if (chore) {
    const c = S.chores.find((x) => String(x.id) === chore.dataset.chore);
    if (!(await confirmDone(c ? c.title : 'Obowiązek'))) return;
  }
  row.classList.add('busy');                 // ticked at once; the list reloads when the server confirms
  try {
    if (shop) await api('PATCH', `shopping/${shop.dataset.shop}`, { done: true });
    else { await api('POST', `chores/${chore.dataset.chore}/done`); toast('Zrobione ✓'); }
    await load();
  } catch (err) {
    row.classList.remove('busy');
    toast(err.message);
  }
  keepAwake();
});

$('#addItem').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = e.target.name;
  const name = input.value.trim();
  if (!name) return;
  input.value = '';
  input.blur();                              // closes the on-screen keyboard
  try {
    const r = await api('POST', 'shopping', { name });
    if (!r.added) toast('Już jest na liście');
    await load();
  } catch (err) {
    toast(err.message);
  }
});

async function poll() {
  if (document.visibilityState !== 'visible' || !S) return;
  try {
    const { version } = await api('GET', 'version');
    if (version !== S.version) await load();
  } catch { /* try again next tick */ }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { load().catch(() => {}); keepAwake(); weather(); departures(); }
});

tick();
setInterval(tick, 10_000);
setInterval(weather, 30 * 60_000);
setInterval(departures, 30_000);
setInterval(poll, 15_000);
keepAwake();
// The weather and the buses wait for the first state: where the panel is comes from the deployment's settings.
load().then(() => { weather(); departures(); })
  .catch((e) => { $('#today').innerHTML = `<div class="empty">${esc(e.message)}</div>`; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
