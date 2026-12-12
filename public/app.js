// Keephouse: the phone app. Plain JS, no build step. State comes from /api/state; a cheap /api/version poll while the app
// is on screen picks up what the other person changed.
'use strict';

const $ = (sel, el = document) => el.querySelector(sel);
const view = $('#view');
const dialog = $('#sheet');
const form = $('#sheetForm');

// Local development: ?as=<email> tries the app as the other person; production ignores it (Cloudflare Access decides).
const AS = new URLSearchParams(location.search).get('as');

let S = null;                      // last /api/state
// The tab comes from the address (#obiady) when there is one, so a bookmark or the tablet can open straight on it.
let tab = location.hash.slice(1) || localStorage.getItem('tab') || 'zakupy';
let weekOffset = 0;                // Obiady: weeks from the current one
let range = null;                  // {from, to} asked of /api/state

// ---- helpers --------------------------------------------------------------------------------------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (gr) => (gr / 100).toLocaleString('pl-PL', { style: 'currency', currency: 'PLN' });
const d = (s) => new Date(`${s}T00:00:00Z`);
const addDays = (s, n) => { const x = d(s); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const fmt = (s, opts) => d(s).toLocaleDateString('pl-PL', { timeZone: 'UTC', ...opts });
const weekday = (s) => (d(s).getUTCDay() + 6) % 7;      // Mon = 0
const mondayOf = (s) => addDays(s, -weekday(s));

function dayLabel(s) {
  if (s === S.today) return 'Dziś';
  if (s === addDays(S.today, 1)) return 'Jutro';
  if (s === addDays(S.today, -1)) return 'Wczoraj';
  return fmt(s, { weekday: 'long', day: 'numeric', month: 'long' });
}

const person = (email) => S.people.find((p) => p.email === email) || { email, name: String(email).split('@')[0], color: '#999' };
const other = () => S.people.find((p) => p.email !== S.me) || person('druga osoba');
const whoLabel = (w) => (w === 'oboje' ? 'Oboje' : person(w).name);
const dot = (email) => `<span class="dot" style="background:${esc(person(email).color)}" title="${esc(person(email).name)}"></span>`;

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2400);
}

async function api(method, path, body) {
  const url = new URL(`/api/${path}`, location.origin);
  if (AS) url.searchParams.set('as', AS);
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
    redirect: 'manual',
  });
  // An expired Cloudflare Access session answers with a redirect to its login page: reload so it shows.
  if (res.type === 'opaqueredirect') {
    location.reload();
    throw new Error('Sesja wygasła – logowanie…');
  }
  if (res.status === 403) throw new Error('Brak dostępu – zaloguj się ponownie.');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Błąd ${res.status}`);
  return data;
}

async function load() {
  const q = range ? `?from=${range.from}&to=${range.to}` : '';
  S = await api('GET', `state${q}`);
  render();
}

async function act(fn, okMsg) {
  try {
    await fn();
    await load();
    if (okMsg) toast(okMsg);
  } catch (e) {
    toast(e.message);
  }
}

// ---- sheet (bottom dialog) -------------------------------------------------------------------------

function sheet(html, handlers) {
  form.innerHTML = html;
  dialog.showModal();
  const first = form.querySelector('[autofocus]');
  if (first) setTimeout(() => first.focus(), 50);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const action = e.submitter?.value || 'save';
    if (action === 'cancel') { dialog.close(); return; }
    const fd = new FormData(form);
    try {
      const msg = await handlers[action](Object.fromEntries(fd), fd);
      dialog.close();
      await load();
      if (typeof msg === 'string') toast(msg);
    } catch (err) {
      toast(err.message);
    }
  };
}
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

const personSeg = (name, value, withBoth) => `<div class="seg">${
  [...(withBoth ? [{ email: 'oboje', name: 'Oboje' }] : []), ...S.people].map((p) =>
    `<label><input type="radio" name="${name}" value="${esc(p.email)}" ${p.email === value ? 'checked' : ''}>${esc(p.name)}</label>`).join('')}</div>`;

const buttons = (editing) => `<div class="btn-row">
  <button class="btn secondary" value="cancel" formnovalidate>Anuluj</button>
  <button class="btn" value="save">Zapisz</button></div>
  ${editing ? '<button class="btn danger" value="delete" formnovalidate>Usuń</button>' : ''}`;

// ---- Zakupy -----------------------------------------------------------------------------------------

function renderZakupy() {
  const open = S.shopping.filter((i) => !i.done);
  const done = S.shopping.filter((i) => i.done);
  const row = (i) => `<div class="row ${i.done ? 'done' : ''}">
    <button class="check ${i.done ? 'on' : ''}" data-act="toggle-item" data-id="${i.id}" data-done="${i.done ? 0 : 1}" aria-label="${i.done ? 'Odznacz' : 'Kupione'}: ${esc(i.name)}"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg></button>
    <div class="grow tap" data-act="edit-item" data-id="${i.id}"><div class="title">${esc(i.name)}</div>${i.qty ? `<div class="sub">${esc(i.qty)}</div>` : ''}</div>
    ${dot(i.created_by)}</div>`;
  // Things bought before, most often first, that aren't on the list now: one tap puts them back.
  const onList = new Set(open.map((i) => i.name.toLowerCase()));
  const quick = [...new Map(S.history.map((n) => [n.toLowerCase(), n])).entries()]
    .filter(([k]) => !onList.has(k)).map(([, n]) => n);
  return `<form class="add" id="addItem">
      <input name="name" placeholder="Dodaj produkt…" autocomplete="off" enterkeyhint="send" aria-label="Produkt">
      <input class="qty" name="qty" placeholder="ilość" autocomplete="off" aria-label="Ilość">
      <button class="btn" aria-label="Dodaj">+</button></form>
    ${quick.length || S.history.length ? `<div class="quick" id="quick" aria-label="Szybko dodaj">${quick.map((n) => `<button class="quick-btn" data-act="quick-add" data-name="${esc(n)}"><b>+</b>${esc(n)}</button>`).join('')}
      <button class="quick-btn quick-more" id="quickMore" data-act="quick-more">Więcej</button></div>` : ''}
    ${open.length ? groupByAisle(open, (i) => i.name).map(([aisle, items]) => `<div class="section-title">${esc(aisle)}</div>
      <div class="card">${items.map(row).join('')}</div>`).join('') : '<div class="empty">Lista pusta – dodaj coś powyżej.</div>'}
    ${done.length ? `<div class="section-title">Kupione (${done.length}) <button class="btn secondary small" data-act="clear-done">Wyczyść</button></div>
      <div class="card">${done.map(row).join('')}</div>` : ''}`;
}

// Keeps the suggestions to two rows, "Więcej" last: chips that would start a third row are hidden.
function fitQuick() {
  const box = $('#quick');
  if (!box) return;
  const chips = [...box.querySelectorAll('[data-act="quick-add"]')];
  const more = $('#quickMore');
  const rows = () => new Set([...chips.filter((c) => !c.hidden), more].map((c) => c.offsetTop)).size;
  const shown = [...chips];
  while (rows() > 2 && shown.length) shown.pop().hidden = true;
}

// "Więcej": everything ever bought that isn't on the list now, by department, to put back with a tap.
async function moreQuick() {
  let names = [];
  try { names = (await api('GET', 'shopping/history')).names; } catch (err) { toast(err.message); return; }
  const onList = new Set(S.shopping.filter((i) => !i.done).map((i) => i.name.toLowerCase()));
  const rest = [...new Map(names.map((n) => [n.toLowerCase(), n])).entries()].filter(([k]) => !onList.has(k)).map(([, n]) => n);
  sheet(`<h2>Dodaj ponownie</h2>
    <div class="hint">Wszystko, co było już na liście. Dotknij, żeby dodać.</div>
    <div id="moreList">${rest.length ? groupByAisle(rest, (n) => n).map(([aisle, list]) => `<div class="section-title">${esc(aisle)}</div>
      <div class="quick">${list.map((n) => `<button type="button" class="quick-btn" data-name="${esc(n)}"><b>+</b>${esc(n)}</button>`).join('')}</div>`).join('')
      : '<div class="empty">Wszystko z historii jest już na liście.</div>'}</div>
    <button class="btn" value="cancel" formnovalidate>Gotowe</button>`, {});
  $('#moreList').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-name]');
    if (!b) return;
    b.disabled = true;
    try {
      await api('POST', 'shopping', { name: b.dataset.name });
      b.remove();
      toast(`Dodano: ${b.dataset.name}`);
    } catch (err) {
      b.disabled = false;
      toast(err.message);
    }
  });
  dialog.addEventListener('close', () => load().catch(() => {}), { once: true });
}

function editItem(itemId) {
  const i = S.shopping.find((x) => x.id === itemId);
  if (!i) return;
  sheet(`<h2>Produkt</h2>
    <label class="field"><span>Nazwa</span><input name="name" value="${esc(i.name)}" required maxlength="80"></label>
    <label class="field"><span>Ilość</span><input name="qty" value="${esc(i.qty)}" maxlength="40"></label>
    <div class="hint">Dodał(a): ${esc(person(i.created_by).name)}</div>${buttons(true)}`, {
    save: (v) => api('PATCH', `shopping/${i.id}`, { name: v.name, qty: v.qty }),
    delete: () => api('DELETE', `shopping/${i.id}`),
  });
}

// ---- Obiady -----------------------------------------------------------------------------------------

function renderObiady() {
  const start = addDays(mondayOf(S.today), weekOffset * 7);
  const days = [...Array(7)].map((_, k) => addDays(start, k));
  const meals = new Map(S.meals.map((m) => [m.date, m]));
  const label = weekOffset === 0 ? 'Ten tydzień' : weekOffset === 1 ? 'Następny tydzień' : weekOffset === -1 ? 'Poprzedni tydzień'
    : `${fmt(start, { day: 'numeric', month: 'short' })} – ${fmt(days[6], { day: 'numeric', month: 'short' })}`;
  const withIngredients = days.filter((x) => meals.get(x)?.ingredients.trim());
  return `<div class="week-nav">
      <button class="icon-btn" data-act="week" data-d="-1" aria-label="Poprzedni tydzień"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
      <strong>${label}</strong>
      <button class="icon-btn" data-act="week" data-d="1" aria-label="Następny tydzień"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>
    <div class="card">${days.map((x) => {
      const m = meals.get(x);
      const n = m ? m.ingredients.split('\n').filter((s) => s.trim()).length : 0;
      return `<div class="row day tap ${x === S.today ? 'today' : ''}" data-act="edit-meal" data-date="${x}">
        <div class="date"><b>${fmt(x, { day: 'numeric' })}</b><span>${fmt(x, { weekday: 'short' })}</span></div>
        <div class="grow">${m ? `<div class="title">${esc(m.title)}</div><div class="sub">${n ? `${n} składn.` : 'bez składników'}${m.note ? ` · ${esc(m.note)}` : ''}</div>`
          : '<div class="sub">+ Zaplanuj obiad</div>'}</div></div>`;
    }).join('')}</div>
    ${withIngredients.length ? `<button class="btn secondary" style="width:100%" data-act="week-to-shopping" data-days="${withIngredients.join(',')}">Dodaj składniki z tygodnia do zakupów</button>` : ''}
    <div class="section-title">Dawno nie było</div>
    ${staleDishes().length ? `<div class="card">${staleDishes().map((s, k) => `<div class="row tap" data-act="plan-dish" data-k="${k}">
        <div class="grow"><div class="title">${esc(s.title)}</div><div class="sub">ostatnio ${esc(ago(s.last))} temu${s.times > 1 ? ` · ${s.times}×` : ''}</div></div>
        <span class="sub">Zaplanuj ›</span></div>`).join('')}</div>`
      : '<div class="hint" style="margin:0 4px">Tu pojawią się obiady, których nie było od ponad 2 tygodni – dotknij, żeby zaplanować je znowu.</div>'}`;
}

// Dinners not cooked in the last two weeks and not planned since, longest ago first.
function staleDishes() {
  const planned = new Set(S.meals.filter((x) => x.date >= S.today).map((x) => x.title.toLowerCase()));
  return S.dishes.filter((s) => s.last < addDays(S.today, -14) && !planned.has(s.title.toLowerCase()))
    .sort((a, b) => a.last.localeCompare(b.last)).slice(0, 10);
}

function ago(date) {
  const w = Math.round((d(S.today) - d(date)) / 6048e5);
  return w < 9 ? `${w} tyg.` : `${Math.round(w / 4.3)} mies.`;
}

// Puts a dinner from "Dawno nie było" on a day (the first free one by default), with its ingredients.
function planDish(dish) {
  const taken = new Map(S.meals.map((m) => [m.date, m.title]));
  let free = S.today;
  while (taken.has(free)) free = addDays(free, 1);
  const items = dish.ingredients.split('\n').map((x) => x.trim()).filter(Boolean);
  sheet(`<h2>${esc(dish.title)}</h2>
    <label class="field"><span>Na kiedy</span><input type="date" name="date" value="${free}" required></label>
    <div class="hint" id="planHint"></div>
    ${items.length ? `<div class="hint">Składniki: ${esc(items.join(', '))}</div>` : ''}
    ${buttons(false)}`, {
    save: (v) => api('PUT', `meals/${v.date}`, { title: dish.title, ingredients: dish.ingredients, note: '' })
      .then(() => `Zaplanowano: ${dayLabel(v.date)}`),
  });
  const hint = () => { const t = taken.get(form.date.value); $('#planHint').textContent = t ? `Zastąpi: ${t}` : ''; };
  form.date.addEventListener('change', hint);
  hint();
}

function editMeal(date) {
  const m = S.meals.find((x) => x.date === date);
  const known = S.dishes;
  sheet(`<h2>${esc(dayLabel(date))}</h2>
    <label class="field"><span>Danie</span><input name="title" value="${esc(m?.title)}" required maxlength="80" autocomplete="off" ${m ? '' : 'autofocus'}></label>

    <label class="field"><span>Składniki (każdy w nowej linii)</span><textarea name="ingredients" placeholder="makaron&#10;pomidory&#10;parmezan">${esc(m?.ingredients)}</textarea></label>
    <label class="field"><span>Notatka</span><input name="note" value="${esc(m?.note)}" maxlength="300" placeholder="np. kto gotuje"></label>
    ${m?.ingredients.trim() ? '<button class="btn secondary" value="shop" formnovalidate>Dodaj składniki do zakupów</button>' : ''}
    ${buttons(!!m)}`, {
    save: (v) => api('PUT', `meals/${date}`, v),
    delete: () => api('DELETE', `meals/${date}`),
    shop: async () => `Dodano do zakupów: ${(await api('POST', `meals/${date}/to-shopping`)).added}`,
  });
  // Typing a dinner cooked before fills in its ingredients, if none are typed yet.
  form.title.addEventListener('change', () => {
    const s = known.find((x) => x.title.toLowerCase() === form.title.value.trim().toLowerCase());
    if (s && !form.ingredients.value.trim()) form.ingredients.value = s.ingredients;
  });
}

// ---- Kalendarz --------------------------------------------------------------------------------------

function renderKalendarz() {
  const upcoming = S.events.filter((e) => e.date >= S.today);
  const byDay = new Map();
  // Public holidays in the next 6 weeks join the list as days of their own.
  for (let k = 0; k <= 42; k++) { const day = addDays(S.today, k); if (holidayOn(day)) byDay.set(day, []); }
  for (const e of upcoming) (byDay.get(e.date) || byDay.set(e.date, []).get(e.date)).push(e);
  return `<button class="btn" style="width:100%" data-act="new-event">+ Wydarzenie</button>
    ${byDay.size ? [...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([day, list]) => `<div class="section-title">${esc(dayLabel(day))}</div>
      <div class="card">${holidayOn(day) ? `<div class="row"><div style="width:58px;flex:none" class="sub"><span class="hring"></span></div>
        <div class="grow"><div class="title">${esc(holidayOn(day))}</div><div class="sub">dzień wolny od pracy</div></div></div>` : ''}${list.map((e) => `<div class="row tap" data-act="edit-event" data-id="${e.id}">
        <div style="width:58px;flex:none" class="sub">${e.time ? `${e.time}${e.end_time ? `<br>${e.end_time}` : ''}` : 'cały dzień'}</div>
        <div class="grow"><div class="title">${esc(e.title)}</div><div class="sub">${esc(whoLabel(e.who))}${e.note ? ` · ${esc(e.note)}` : ''}</div></div>
        ${e.who === 'oboje' ? '' : dot(e.who)}</div>`).join('')}</div>`).join('')
      : '<div class="empty">Nic zaplanowanego na najbliższe tygodnie.</div>'}
    <div class="hint" style="margin:16px 4px">Wspólny kalendarz waszej dwójki: widać tu najbliższe 6 tygodni. Te same wydarzenia,
      razem z obowiązkami, mogą być też w aplikacji Kalendarz na iPhonie: ⚙ Ustawienia → „Subskrybuj w aplikacji Kalendarz”.</div>`;
}

function editEvent(eventId) {
  const e = eventId ? S.events.find((x) => x.id === eventId) : null;
  sheet(`<h2>${e ? 'Wydarzenie' : 'Nowe wydarzenie'}</h2>
    <label class="field"><span>Co</span><input name="title" value="${esc(e?.title)}" required maxlength="100" ${e ? '' : 'autofocus'}></label>
    <label class="field"><span>Kiedy</span><input type="date" name="date" value="${e?.date || S.today}" required></label>
    <div class="inline"><label class="field"><span>Od (puste = cały dzień)</span><input type="time" name="time" value="${e?.time || ''}"></label>
      <label class="field"><span>Do</span><input type="time" name="end_time" value="${e?.end_time || ''}"></label></div>
    <div class="field"><span>Kogo dotyczy</span>${personSeg('who', e?.who || 'oboje', true)}</div>
    <label class="field"><span>Notatka</span><input name="note" value="${esc(e?.note)}" maxlength="500"></label>
    ${buttons(!!e)}`, {
    save: (v) => (e ? api('PATCH', `events/${e.id}`, v) : api('POST', 'events', v)),
    delete: () => api('DELETE', `events/${e.id}`),
  });
}

// ---- Obowiązki --------------------------------------------------------------------------------------

const WEEKDAYS = ['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'nd'];

function ruleLabel(rule) {
  const [kind, arg] = rule.split(':');
  if (kind === 'days') return arg === '1' ? 'codziennie' : arg === '7' ? 'co tydzień' : `co ${arg} dni`;
  if (kind === 'weekly') return arg.split(',').map((n) => WEEKDAYS[n - 1]).join(', ');
  if (kind === 'monthly') return `co miesiąc, ${arg}.`;
  return 'jednorazowo';
}

function renderObowiazki() {
  const t = S.today;
  const groups = [
    ['Zaległe', (c) => c.due < t],
    ['Dziś', (c) => c.due === t],
    ['Ten tydzień', (c) => c.due > t && c.due <= addDays(t, 6)],
    ['Później', (c) => c.due > addDays(t, 6)],
  ];
  return `<button class="btn" style="width:100%" data-act="new-chore">+ Obowiązek</button>
    ${S.chores.length ? groups.map(([name, test]) => {
      const list = S.chores.filter(test);
      return list.length ? `<div class="section-title">${name}</div><div class="card">${list.map((c) => `<div class="row">
        <button class="check" data-act="chore-done" data-id="${c.id}" aria-label="Zrobione: ${esc(c.title)}"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg></button>
        <div class="grow tap" data-act="edit-chore" data-id="${c.id}"><div class="title">${esc(c.title)}</div>
          <div class="sub">${c.due < t ? `<span class="chip late">${esc(fmt(c.due, { day: 'numeric', month: 'short' }))}</span> ` : c.due > t ? `${esc(fmt(c.due, { weekday: 'short', day: 'numeric', month: 'short' }))} · ` : ''}${esc(ruleLabel(c.rule))} · ${esc(whoLabel(c.who))}${c.last_done_by ? ` · ostatnio: ${esc(person(c.last_done_by).name)}` : ''}</div></div>
        ${c.who === 'oboje' ? '' : dot(c.who)}</div>`).join('')}</div>` : '';
    }).join('') : '<div class="empty">Dodaj np. „Wynieść śmieci” co wtorek albo „Rachunek za prąd” co miesiąc.</div>'}`;
}

function editChore(choreId) {
  const c = choreId ? S.chores.find((x) => x.id === choreId) : null;
  const [kind, arg] = (c?.rule || `weekly:${weekday(S.today) + 1}`).split(':');
  const days = kind === 'weekly' ? arg.split(',') : [String(weekday(S.today) + 1)];
  sheet(`<h2>${c ? 'Obowiązek' : 'Nowy obowiązek'}</h2>
    <label class="field"><span>Co</span><input name="title" value="${esc(c?.title)}" required maxlength="100" ${c ? '' : 'autofocus'}></label>
    <div class="field"><span>Kto</span>${personSeg('who', c?.who || 'oboje', true)}</div>
    <label class="field"><span>Jak często</span><select name="kind">
      <option value="once" ${kind === 'once' ? 'selected' : ''}>Jednorazowo</option>
      <option value="weekly" ${kind === 'weekly' ? 'selected' : ''}>W wybrane dni tygodnia</option>
      <option value="days" ${kind === 'days' ? 'selected' : ''}>Co ileś dni</option>
      <option value="monthly" ${kind === 'monthly' ? 'selected' : ''}>Co miesiąc</option></select></label>
    <div data-kind="weekly" class="seg weekdays">${WEEKDAYS.map((w, k) => `<label><input type="checkbox" name="wd" value="${k + 1}" ${days.includes(String(k + 1)) ? 'checked' : ''}>${w}</label>`).join('')}</div>
    <label data-kind="days" class="field"><span>Co ile dni</span><input type="number" name="every" min="1" max="365" value="${kind === 'days' ? arg : 7}" inputmode="numeric"></label>
    <label data-kind="monthly" class="field"><span>Którego dnia miesiąca</span><input type="number" name="dom" min="1" max="31" value="${kind === 'monthly' ? arg : 10}" inputmode="numeric"></label>
    <label class="field"><span>${c ? 'Najbliższy termin' : 'Pierwszy termin'}</span><input type="date" name="due" value="${c?.due || S.today}" required></label>
    ${buttons(!!c)}`, {
    save: (v, fd) => {
      const rule = v.kind === 'weekly' ? `weekly:${fd.getAll('wd').join(',') || '1'}`
        : v.kind === 'days' ? `days:${Math.max(1, Number(v.every) || 1)}`
        : v.kind === 'monthly' ? `monthly:${Math.min(31, Math.max(1, Number(v.dom) || 1))}` : 'once';
      const body = { title: v.title, who: v.who, rule, due: v.due };
      return c ? api('PATCH', `chores/${c.id}`, body) : api('POST', 'chores', body);
    },
    delete: () => api('DELETE', `chores/${c.id}`),
  });
  const sync = () => form.querySelectorAll('[data-kind]').forEach((el) => { el.hidden = el.dataset.kind !== form.kind.value; });
  form.kind.addEventListener('change', sync);
  sync();
}

// ---- Rozliczenia ------------------------------------------------------------------------------------

const SPLIT = { half: 'po połowie', full: 'całość za drugą osobę', settle: 'oddanie', custom: 'kwotowo' };

function splitLabel(e) {
  if (e.split !== 'custom') return SPLIT[e.split];
  const ower = S.people.find((p) => p.email !== e.paid_by) || other();
  return `kwotowo, ${ower.name}: ${money(e.share)}`;
}

function recurringRows() {
  if (!S.recurring.length) return '';
  return `<div class="section-title">Cykliczne <button class="btn secondary small" data-act="new-recurring">+ Dodaj</button></div>
    <div class="card">${S.recurring.map((r) => `<div class="row tap" data-act="edit-recurring" data-id="${r.id}" ${r.active ? '' : 'style="opacity:.55"'}>
      ${dot(r.paid_by)}<div class="grow"><div class="title">↻ ${esc(r.title)}</div>
      <div class="sub">${esc(ruleLabel(r.rule))} · ${r.active ? `następny ${esc(fmt(r.next_date, { day: 'numeric', month: 'short' }))}` : 'wstrzymany'} · ${esc(splitLabel(r))}</div></div>
      <span class="money">${money(r.amount)}</span></div>`).join('')}</div>`;
}

function renderRozliczenia() {
  const b = S.balance;
  const o = other();
  const month = S.today.slice(0, 7);
  const shared = S.expenses.filter((e) => e.split !== 'settle' && e.date.startsWith(month));
  const total = shared.reduce((s, e) => s + e.amount, 0);
  const byCat = {};
  for (const e of shared) byCat[e.category] = (byCat[e.category] || 0) + e.amount;
  const byMonth = new Map();
  for (const e of S.expenses) {
    const k = e.date.slice(0, 7);
    (byMonth.get(k) || byMonth.set(k, []).get(k)).push(e);
  }
  return `<div class="card balance">
      ${b === 0 ? '<div class="amount">Jesteście kwita</div><div class="who">nikt nikomu nic nie oddaje</div>'
        : `<div class="who">${b > 0 ? `${esc(o.name)} oddaje Tobie` : `Oddajesz: ${esc(o.name)}`}</div>
           <div class="amount money ${b > 0 ? 'plus' : 'minus'}">${money(Math.abs(b))}</div>`}
      <div class="btn-row" style="margin-top:12px">
        <button class="btn" data-act="new-expense">+ Wydatek</button>
        ${b !== 0 ? '<button class="btn secondary" data-act="settle">Rozlicz</button>' : ''}</div>
      ${S.recurring.length ? '' : '<button class="btn secondary small" style="margin-top:10px" data-act="new-recurring">↻ Dodaj wydatek cykliczny (czynsz, Netflix…)</button>'}</div>
    ${recurringRows()}
    ${total ? `<div class="section-title">Wspólne wydatki w tym miesiącu</div>
      <div class="card"><div class="row"><div class="grow"><b>Razem</b></div><b class="money">${money(total)}</b></div>
      ${Object.entries(byCat).sort((a, c) => c[1] - a[1]).map(([cat, v]) => `<div class="row"><div class="grow">${esc(cat)}</div><span class="money">${money(v)}</span></div>`).join('')}</div>` : ''}
    ${[...byMonth].map(([k, list]) => `<div class="section-title">${esc(fmt(`${k}-01`, { month: 'long', year: 'numeric' }))}</div>
      <div class="card">${list.map((e) => `<div class="row tap" data-act="edit-expense" data-id="${e.id}">
        ${dot(e.paid_by)}<div class="grow"><div class="title">${e.recurring_id ? '↻ ' : ''}${esc(e.title)}</div>
        <div class="sub">${esc(person(e.paid_by).name)} · ${esc(splitLabel(e))}${e.split === 'settle' ? '' : ` · ${esc(e.category)}`} · ${esc(fmt(e.date, { day: 'numeric', month: 'short' }))}</div></div>
        <span class="money">${money(e.amount)}</span></div>`).join('')}</div>`).join('')
      || '<div class="empty">Brak wydatków. Dodaj pierwszy – zakupy, rachunek, kino…</div>'}`;
}

const zl = (gr) => (gr / 100).toFixed(2).replace('.', ',');
const parseZl = (s) => Math.round(Number(String(s || '').replace(/\s/g, '').replace(',', '.')) * 100);

/** Amount, title, who paid, split (with the exact part of the one who didn't pay) and category: expenses and recurring. */
function moneyFields(x, defaultCategory) {
  const split = x?.split || 'half';
  return `<div data-money style="display:flex;flex-direction:column;gap:12px"><label class="field"><span>Kwota (zł)</span><input name="amount" inputmode="decimal" required value="${x ? zl(x.amount) : ''}" placeholder="0,00" ${x ? '' : 'autofocus'}></label>
    <label class="field"><span>Za co</span><input name="title" value="${esc(x?.title)}" required maxlength="80" placeholder="np. Biedronka, prąd, czynsz"></label>
    <div class="field"><span>Kto zapłacił</span>${personSeg('paid_by', x?.paid_by || S.me, false)}</div>
    <div class="field"><span>Podział</span><div class="seg">
      <label><input type="radio" name="split" value="half" ${split === 'half' ? 'checked' : ''}>Po połowie</label>
      <label><input type="radio" name="split" value="custom" ${split === 'custom' ? 'checked' : ''}>Kwotowo</label>
      <label><input type="radio" name="split" value="full" ${split === 'full' ? 'checked' : ''}>Całość za drugą osobę</label></div></div>
    <div class="field" data-custom><span id="shareLabel">Część drugiej osoby (zł)</span>
      <input name="share" inputmode="decimal" value="${x?.split === 'custom' ? zl(x.share) : ''}" placeholder="0,00">
      <div class="hint" id="shareHint"></div></div>
    <label class="field"><span>Kategoria</span><select name="category">${S.categories.map((c) => `<option ${c === (x?.category || defaultCategory) ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div>`;
}

// Keeps the "Kwotowo" part labelled with the right person and shows what is left for the one who paid.
function bindMoneyFields() {
  const sync = () => {
    const custom = form.querySelector('[name="split"]:checked')?.value === 'custom';
    form.querySelector('[data-custom]').hidden = !custom;
    form.share.required = custom;
    if (!custom) return;
    const payer = person(form.querySelector('[name="paid_by"]:checked')?.value || S.me);
    const ower = S.people.find((p) => p.email !== payer.email) || other();
    $('#shareLabel').textContent = `Część: ${ower.name} (zł)`;
    const amount = parseZl(form.amount.value);
    const share = parseZl(form.share.value);
    $('#shareHint').textContent = !amount || Number.isNaN(share) ? `${ower.name} odda tyle osobie, która zapłaciła (${payer.name}).`
      : share > amount ? 'Część jest większa niż cała kwota.'
      : `${payer.name}: ${money(amount - share)} · ${ower.name}: ${money(share)} – ${ower.name} oddaje ${money(share)}.`;
  };
  // On the money block itself, which is new with every sheet; the form element is shared by all sheets.
  const block = form.querySelector('[data-money]');
  block.addEventListener('input', sync);
  block.addEventListener('change', sync);
  sync();
}

function editExpense(expenseId) {
  const e = expenseId ? S.expenses.find((x) => x.id === expenseId) : null;
  if (e?.split === 'settle') return settle(e);
  sheet(`<h2>${e ? 'Wydatek' : 'Nowy wydatek'}</h2>
    ${moneyFields(e, 'jedzenie')}
    <label class="field"><span>Data</span><input type="date" name="date" value="${e?.date || S.today}" required></label>
    ${e?.recurring_id ? '<div class="hint">Dodany automatycznie z wydatku cyklicznego. Zmiany dotyczą tylko tego jednego.</div>' : ''}
    ${buttons(!!e)}`, {
    save: (v) => (e ? api('PATCH', `expenses/${e.id}`, v) : api('POST', 'expenses', v)),
    delete: () => api('DELETE', `expenses/${e.id}`),
  });
  bindMoneyFields();
}

function editRecurring(recId) {
  const r = recId ? S.recurring.find((x) => x.id === recId) : null;
  const [kind, arg] = (r?.rule || `monthly:${Number(S.today.slice(8))}`).split(':');
  sheet(`<h2>${r ? 'Wydatek cykliczny' : 'Nowy wydatek cykliczny'}</h2>
    ${moneyFields(r, 'rachunki')}
    <label class="field"><span>Jak często</span><select name="kind">
      <option value="monthly" ${kind === 'monthly' ? 'selected' : ''}>Co miesiąc</option>
      <option value="weekly" ${kind === 'weekly' ? 'selected' : ''}>Co tydzień</option>
      <option value="days" ${kind === 'days' ? 'selected' : ''}>Co ileś dni</option></select></label>
    <label data-kind="monthly" class="field"><span>Którego dnia miesiąca</span><input type="number" name="dom" min="1" max="31" value="${kind === 'monthly' ? arg : 10}" inputmode="numeric"></label>
    <label data-kind="weekly" class="field"><span>W który dzień tygodnia</span><select name="wd">${WEEKDAYS.map((w, k) => `<option value="${k + 1}" ${kind === 'weekly' && arg === String(k + 1) ? 'selected' : ''}>${w}</option>`).join('')}</select></label>
    <label data-kind="days" class="field"><span>Co ile dni</span><input type="number" name="every" min="1" max="365" value="${kind === 'days' ? arg : 30}" inputmode="numeric"></label>
    <label class="field"><span>${r ? 'Najbliższe dodanie' : 'Pierwsze dodanie'}</span><input type="date" name="next_date" value="${r?.next_date || S.today}" required></label>
    ${r ? `<label class="row card" style="margin:0"><div class="grow">Aktywny<div class="sub">wyłącz, żeby wstrzymać bez usuwania</div></div>
      <input type="checkbox" name="active" ${r.active ? 'checked' : ''} style="width:26px;min-height:26px"></label>` : ''}
    <div class="hint">W tym dniu wydatek sam pojawi się na liście i w saldzie (rano albo przy otwarciu aplikacji). Usunięcie zatrzymuje tylko przyszłe – dodane już zostają.</div>
    ${buttons(!!r)}`, {
    save: (v) => {
      const rule = v.kind === 'weekly' ? `weekly:${v.wd}` : v.kind === 'days' ? `days:${Math.max(1, Number(v.every) || 1)}`
        : `monthly:${Math.min(31, Math.max(1, Number(v.dom) || 1))}`;
      const body = { title: v.title, amount: v.amount, paid_by: v.paid_by, split: v.split, share: v.share, category: v.category, rule, next_date: v.next_date, active: r ? v.active === 'on' : true };
      return r ? api('PATCH', `recurring/${r.id}`, body) : api('POST', 'recurring', body);
    },
    delete: () => api('DELETE', `recurring/${r.id}`),
  });
  bindMoneyFields();
  const syncKind = () => form.querySelectorAll('[data-kind]').forEach((el) => { el.hidden = el.dataset.kind !== form.kind.value; });
  form.kind.addEventListener('change', syncKind);
  syncKind();
}

function settle(e) {
  const b = S.balance;
  const o = other();
  // Whoever owes pays: a positive balance means the other person pays me.
  const payer = e ? e.paid_by : (b > 0 ? o.email : S.me);
  const amount = e ? e.amount : Math.abs(b);
  sheet(`<h2>Rozliczenie</h2>
    <div class="field"><span>Kto oddaje</span>${personSeg('paid_by', payer, false)}</div>
    <label class="field"><span>Kwota (zł)</span><input name="amount" inputmode="decimal" required value="${(amount / 100).toFixed(2).replace('.', ',')}"></label>
    <label class="field"><span>Data</span><input type="date" name="date" value="${e?.date || S.today}" required></label>
    <div class="hint">Zapisuje oddanie pieniędzy (np. przelew BLIK). Saldo się wyzeruje, jeśli kwota jest pełna.</div>
    ${buttons(!!e)}`, {
    save: (v) => {
      const body = { ...v, split: 'settle', title: 'Oddanie', category: 'inne' };
      return e ? api('PATCH', `expenses/${e.id}`, body) : api('POST', 'expenses', body);
    },
    delete: () => api('DELETE', `expenses/${e.id}`),
  });
}

// ---- Karteczki ---------------------------------------------------------------------------------------

// Notes for the kitchen panel: a line of text, a finger drawing, or both. They stay until taken down (here or on the
// panel).
function openNotes() {
  const del = Object.fromEntries(S.notes.map((n) => [`del:${n.id}`, () => api('DELETE', `notes/${n.id}`).then(() => 'Zdjęto karteczkę')]));
  sheet(`<h2>Karteczki na lodówce</h2>
    <div class="hint">Pojawią się na panelu w kuchni.</div>
    <label class="field"><span>Napisz</span><input name="text" maxlength="140" placeholder="np. Kup kwiaty dla mamy" autocomplete="off"></label>
    <div class="field"><span>…albo narysuj palcem</span><canvas class="pad" id="pad"></canvas>
      <div class="pad-tools"><button type="button" class="pen-pick" data-pick aria-expanded="false" aria-label="Kolor: ${PEN_COLORS[0][1]}">
          <span class="pen" style="background:${PEN_COLORS[0][0]}"></span><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
        <button type="button" class="btn secondary" data-width aria-pressed="false">Grubo</button><span class="grow"></span>
        <button type="button" class="icon-btn" data-undo aria-label="Cofnij"><svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button>
        <button type="button" class="icon-btn" data-clear aria-label="Wyczyść rysunek"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button></div>
      <div class="pen-palette" hidden>${PEN_COLORS.map(([c, name], k) => `<button type="button" class="pen" data-pen="${c}" style="background:${c}" aria-label="${name}" aria-pressed="${k === 0}"></button>`).join('')}</div></div>
    <div class="btn-row"><button class="btn secondary" value="cancel" formnovalidate>Zamknij</button><button class="btn" value="save">Przyklej</button></div>
    ${S.notes.length ? `<div class="section-title">Na lodówce (${S.notes.length})</div>
      ${S.notes.map((n) => `<div class="note-card"><div class="grow">${n.text ? `<div>${esc(n.text)}</div>` : ''}${noteSvg(n.drawing)}
        <div class="sub">${esc(person(n.created_by).name)} · ${esc(fmt(n.created_at.slice(0, 10), { day: 'numeric', month: 'short' }))}</div></div>
        <button class="btn" value="del:${n.id}" formnovalidate>Zdejmij</button></div>`).join('')}` : ''}`, {
    save: (v) => {
      const drawing = pad.value();
      if (!v.text.trim() && !drawing) throw new Error('Napisz albo narysuj coś');
      return api('POST', 'notes', { text: v.text, drawing }).then(() => 'Przyklejone na lodówce');
    },
    ...del,
  });
  const pad = drawPad($('#pad'));
  const palette = form.querySelector('.pen-palette');
  const pick = form.querySelector('[data-pick]');
  const unfold = (open) => { palette.hidden = !open; pick.setAttribute('aria-expanded', String(open)); };
  form.querySelector('.pad-tools').parentElement.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-pick')) unfold(palette.hidden);
    else if (b.dataset.pen) {
      pad.setColor(b.dataset.pen);
      form.querySelectorAll('[data-pen]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      pick.querySelector('.pen').style.background = b.dataset.pen;
      pick.setAttribute('aria-label', `Kolor: ${b.getAttribute('aria-label')}`);
      unfold(false);
    } else if (b.hasAttribute('data-width')) {
      const thick = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(thick));
      b.textContent = thick ? 'Cienko' : 'Grubo';
      pad.setWidth(thick ? 18 : 8);
    } else if (b.hasAttribute('data-undo')) pad.undo();
    else if (b.hasAttribute('data-clear')) pad.clear();
  });
}

// ---- Powiadomienia ----------------------------------------------------------------------------------

const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function b64urlToBytes(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

// iOS only lets an installed (home-screen) web app ask, and only straight from a tap: requestPermission comes first.
async function enablePush() {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Powiadomienia zablokowane – włącz je w Ustawieniach iPhone’a → Powiadomienia → Keephouse.');
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(S.push.key) });
  await api('POST', 'push/subscribe', { subscription: sub.toJSON() });
}

async function disablePush() {
  const sub = await currentSubscription();
  if (sub) {
    await api('POST', 'push/unsubscribe', { endpoint: sub.endpoint });
    await sub.unsubscribe();
  }
}

/** The Powiadomienia block of Settings, filled in once we know whether this phone is subscribed. */
async function pushSection() {
  if (!S.push?.key) return '<div class="hint">Powiadomienia nie są jeszcze skonfigurowane na serwerze.</div>';
  if (!pushSupported()) {
    return standalone() ? '<div class="hint">Ten telefon nie obsługuje powiadomień (iOS 16.4 lub nowszy).</div>'
      : '<div class="hint">Powiadomienia działają tylko w aplikacji z ekranu początkowego: Safari → Udostępnij → „Do ekranu początkowego”, potem otwórz Keephouse z ikony.</div>';
  }
  const sub = await currentSubscription().catch(() => null);
  if (!sub || Notification.permission !== 'granted') {
    return '<button type="button" class="btn secondary" data-push="enable">Włącz powiadomienia na tym telefonie</button>';
  }
  const p = S.push.prefs;
  return `<label class="row card" style="margin:0"><div class="grow">Gdy druga osoba coś doda<div class="sub">zakupy, wydatki, kalendarz</div></div>
      <input type="checkbox" name="p_changes" ${p.changes ? 'checked' : ''} style="width:26px;min-height:26px"></label>
    <label class="row card" style="margin:0"><div class="grow">Poranne podsumowanie o 8:00<div class="sub">wydarzenia, obowiązki i obiad na dziś</div></div>
      <input type="checkbox" name="p_morning" ${p.morning ? 'checked' : ''} style="width:26px;min-height:26px"></label>
    <div class="btn-row"><button type="button" class="btn secondary small" data-push="test">Wyślij testowe</button>
      <button type="button" class="btn secondary small" data-push="disable">Wyłącz na tym telefonie</button></div>`;
}

// ---- Ustawienia -------------------------------------------------------------------------------------

async function openSettings() {
  const me = person(S.me);
  let cal = '';
  try { cal = (await api('GET', 'calendar-link')).url; } catch { /* shown as unavailable */ }
  const webcal = cal.replace(/^https?:/, 'webcal:');
  const push = await pushSection();
  sheet(`<h2>Ustawienia</h2>
    <label class="field"><span>Twoje imię</span><input name="name" value="${esc(me.name)}" required maxlength="30"></label>
    <label class="field"><span>Twój kolor</span><input type="color" name="color" value="${esc(me.color)}"></label>
    <div class="hint">Zalogowano jako ${esc(S.me)}</div>
    <div class="section-title">Powiadomienia</div>
    <div id="pushBox" style="display:flex;flex-direction:column;gap:8px">${push}</div>
    <div class="section-title">Kalendarz w iPhonie</div>
    ${cal ? `<a class="btn secondary" href="${esc(webcal)}" style="text-align:center;text-decoration:none">Subskrybuj w aplikacji Kalendarz</a>
      <div class="hint">Wydarzenia i obowiązki pojawią się w kalendarzu iPhone'a (odświeżanie co godzinę). Nie udostępniaj tego linku – kto go ma, widzi kalendarz:</div>
      <div class="link-box">${esc(cal)}</div>` : '<div class="hint">Niedostępne offline.</div>'}
    <div class="section-title">Aplikacja na ekranie głównym</div>
    <div class="hint">Safari → Udostępnij → „Do ekranu początkowego”. Keephouse otworzy się wtedy jak zwykła aplikacja.</div>
    ${buttons(false)}`, {
    save: async (v) => {
      await api('PUT', 'people/me', { name: v.name, color: v.color });
      if (form.querySelector('[name="p_changes"]')) {
        await api('PUT', 'push/prefs', { changes: v.p_changes === 'on', morning: v.p_morning === 'on' });
      }
    },
  });
  $('#pushBox').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-push]');
    if (!b) return;
    b.disabled = true;
    try {
      if (b.dataset.push === 'enable') { await enablePush(); toast('Powiadomienia włączone'); }
      else if (b.dataset.push === 'disable') { await disablePush(); toast('Wyłączone na tym telefonie'); }
      else if (b.dataset.push === 'test') { await api('POST', 'push/test'); toast('Wysłano – powinno zaraz przyjść'); }
      if (b.dataset.push !== 'test') {
        S = await api('GET', 'state');
        $('#pushBox').innerHTML = await pushSection();
      }
    } catch (err) {
      toast(err.message);
    } finally {
      b.disabled = false;
    }
  });
}

// ---- render & events --------------------------------------------------------------------------------

const TITLES = { zakupy: 'Zakupy', obiady: 'Obiady', kalendarz: 'Kalendarz', obowiazki: 'Obowiązki', rozliczenia: 'Rozliczenia' };
const RENDER = { zakupy: renderZakupy, obiady: renderObiady, kalendarz: renderKalendarz, obowiazki: renderObowiazki, rozliczenia: renderRozliczenia };

function render() {
  if (!S) return;
  if (!RENDER[tab]) tab = 'zakupy';
  $('#title').textContent = TITLES[tab];
  $('#notesCount').textContent = S.notes.length;
  $('#notesCount').hidden = !S.notes.length;
  document.querySelectorAll('.tabs button').forEach((b) => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  // Keep a half-typed product when the list refreshes underneath it.
  const typing = document.activeElement?.closest('#addItem') ? { name: $('#addItem').name.value, qty: $('#addItem').qty.value, field: document.activeElement.name } : null;
  view.innerHTML = RENDER[tab]();
  fitQuick();
  if (typing && $('#addItem')) {
    $('#addItem').name.value = typing.name;
    $('#addItem').qty.value = typing.qty;
    $('#addItem')[typing.field]?.focus();
  }
}

document.querySelector('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  tab = b.dataset.tab;
  localStorage.setItem('tab', tab);
  history.replaceState(null, '', `${location.search}#${tab}`);
  render();
  window.scrollTo(0, 0);
});

$('#settingsBtn').addEventListener('click', openSettings);
$('#notesBtn').addEventListener('click', () => { if (S) openNotes(); });

view.addEventListener('submit', (e) => {
  if (e.target.id !== 'addItem') return;
  e.preventDefault();
  const f = e.target;
  const name = f.name.value.trim();
  if (!name) return;
  const qty = f.qty.value.trim();
  f.name.value = '';
  f.qty.value = '';
  f.name.focus();
  act(() => api('POST', 'shopping', { name, qty }));
});

view.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const { act: a, id } = el.dataset;
  if (a === 'toggle-item') act(() => api('PATCH', `shopping/${id}`, { done: el.dataset.done === '1' }));
  else if (a === 'edit-item') editItem(id);
  else if (a === 'clear-done') act(() => api('POST', 'shopping/clear-done'), 'Wyczyszczono kupione');
  else if (a === 'quick-add') act(() => api('POST', 'shopping', { name: el.dataset.name }));
  else if (a === 'quick-more') moreQuick();
  else if (a === 'plan-dish') planDish(staleDishes()[Number(el.dataset.k)]);
  else if (a === 'week') {
    weekOffset += Number(el.dataset.d);
    const start = addDays(mondayOf(S.today), weekOffset * 7);
    range = { from: start < addDays(S.today, -7) ? start : addDays(S.today, -7), to: addDays(start, 6) > addDays(S.today, 42) ? addDays(start, 6) : addDays(S.today, 42) };
    act(async () => {});
  } else if (a === 'edit-meal') editMeal(el.dataset.date);
  else if (a === 'week-to-shopping') {
    act(async () => {
      let added = 0;
      for (const day of el.dataset.days.split(',')) added += (await api('POST', `meals/${day}/to-shopping`)).added;
      toast(`Dodano do zakupów: ${added}`);
    });
  } else if (a === 'new-event') editEvent(null);
  else if (a === 'edit-event') editEvent(id);
  else if (a === 'new-chore') editChore(null);
  else if (a === 'edit-chore') editChore(id);
  else if (a === 'chore-done') act(() => api('POST', `chores/${id}/done`), 'Zrobione ✓');
  else if (a === 'new-expense') editExpense(null);
  else if (a === 'edit-expense') editExpense(id);
  else if (a === 'settle') settle(null);
  else if (a === 'new-recurring') editRecurring(null);
  else if (a === 'edit-recurring') editRecurring(id);
});

// Poll a single number while the app is visible; pull the full state only when it changed.
async function poll() {
  if (document.visibilityState !== 'visible' || !S || dialog.open) return;
  try {
    const { version } = await api('GET', 'version');
    if (version !== S.version) await load();
  } catch { /* offline for a moment: try again next tick */ }
}
setInterval(poll, 4000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load().catch(() => {}); });
// A tapped notification may switch an open app to another tab through the address (#rozliczenia).
window.addEventListener('hashchange', () => {
  const t = location.hash.slice(1);
  if (RENDER[t] && t !== tab) { tab = t; localStorage.setItem('tab', tab); render(); }
});

load().catch((e) => { view.innerHTML = `<div class="empty">${esc(e.message)}</div>`; });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
