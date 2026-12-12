# Keephouse

**A shared household app for your phones, plus a kitchen dashboard on an old tablet.**

![The Keephouse kitchen panel on a tablet and the shopping list on a phone](docs/images/hero.png)

Shopping list, dinner plan, calendar, chores and shared expenses in one installable web app. Whatever one person
adds shows up on the other phones within seconds, and on a wall-mounted tablet in the kitchen that doubles as a clock,
a weather display and a fridge door for notes.

Keephouse started as a private app for a two-person household and has been in daily use there since. When an old
tablet turned up in a drawer, it became the kitchen panel: a quiet, always-on screen showing what's planned for today.

**Keephouse is actively developed.** It is used every day, and new features and fixes come from the everyday needs of
the people who use it: when something at home is awkward, the app changes. See the [Roadmap](#roadmap) for what's next.

> The interface is in **Polish** (dates, public holidays and the time zone too). The Polish names of the screens are
> given in *italics* below.

## Features

The **phone app** is where the household plans and records things. The **kitchen panel** on the tablet shows the day at a
glance and handles the quick jobs you do while standing in the kitchen. Both work on the same data, and a change on
either one shows up everywhere within seconds.

### At a glance: phone or tablet?

| | Phone app | Kitchen panel |
|---|---|---|
| Shopping list | add, edit, tick off, clear, re-add past items | see, tick off, add |
| Dinner plan | plan the week, ingredients to the shopping list | today's and tomorrow's dinner |
| Calendar | add and edit events, subscribe in the phone's calendar | today's and tomorrow's events, month view |
| Chores | add, edit, tick off | today's and overdue (tick off with a confirmation), this week |
| Shared expenses | add expenses, recurring ones, settle up | none (money stays on the phones) |
| Notes | write or draw, take down | shown as sticky notes, enlarge, take down |
| Clock, weather, buses | none | large clock, current weather, next departures |
| Notifications | push notifications and an 8:00 summary | none (always on screen) |
| Settings | name, colour, calendar link, notifications | none |

### Phone app (installable PWA)

Installed from the browser to the home screen, it opens instantly like a native app (its shell is cached). It's dark-themed
("night and neon lime"), with WCAG AA contrast, and everything you add is marked with a dot in your colour.

| Shopping | Dinners | Calendar | Chores | Expenses |
|:---:|:---:|:---:|:---:|:---:|
| <img src="docs/images/phone-zakupy.png" width="160" alt="Shopping list grouped by shop department, with one-tap suggestions"> | <img src="docs/images/phone-obiady.png" width="160" alt="A week of dinners, with ingredients"> | <img src="docs/images/phone-kalendarz.png" width="160" alt="Upcoming events for everyone or one person"> | <img src="docs/images/phone-obowiazki.png" width="160" alt="Chores grouped into overdue, today and this week"> | <img src="docs/images/phone-rozliczenia.png" width="160" alt="Balance, recurring expenses and monthly totals"> |

| Notes for the fridge | Settings |
|:---:|:---:|
| <img src="docs/images/phone-karteczki.png" width="160" alt="Writing or drawing a note for the kitchen panel"> | <img src="docs/images/phone-ustawienia.png" width="160" alt="Name, colour, notifications and the calendar link"> |

- **Shopping list** (*Zakupy*)
  - Add items with an optional quantity, then tick them off. Bought items move to a *Kupione* section, and *Wyczyść*
    clears them.
  - The list is grouped by shop department in walking order (vegetables, bread, dairy, meat, frozen, pantry, breakfast,
    sweets, drinks, household, toiletries), guessed from the item's name.
  - Adding something already on the list is skipped, whatever its letter case.
  - Under the field, one-tap suggestions show what you've bought in the last two weeks, most frequent first. *Więcej*
    opens everything ever bought, grouped by department, to put back on the list with a tap.
- **Dinner plan** (*Obiady*)
  - Plan a week at a time and move between weeks. Each day has a dinner, its ingredients (one per line) and a note.
  - Add the ingredients of one day, or the whole week, to the shopping list in one go, skipping what's already there.
  - Typing a dinner you've cooked before brings its ingredients along.
  - *Dawno nie było* lists dinners not cooked for over two weeks, longest ago first. Tap one to plan it, with its
    ingredients, on the first free day or a day you choose.
- **Calendar** (*Kalendarz*)
  - Events for everyone or for one person, all-day or with a start and end time, with a note.
  - Polish public holidays over the next six weeks appear in the list, Easter-based ones computed.
  - Settings give you a private link to subscribe in the phone's own Calendar app (iPhone or any `.ics` client). The
    feed has events and chores and refreshes hourly.
- **Chores** (*Obowiązki*)
  - One-off, on chosen weekdays, every N days, or monthly on a given day (e.g. "electricity bill by the 10th"), for
    everyone or one person.
  - Ticking a chore moves it to its next date. Done early, it doesn't skip a turn.
  - Grouped into overdue, today, this week and later.
- **Shared expenses** (*Rozliczenia*), a Splitwise replacement
  - Each expense records who paid, a category and the split: half each, an exact amount for the other person (both
    parts shown as you type), or the whole amount for the other person.
  - The balance says who owes whom. *Rozlicz* records a payback (a bank transfer, BLIK…) and brings it to zero.
  - A monthly total of shared spending by category, and the history grouped by month.
- **Recurring expenses** (*Cykliczne*)
  - Rent, subscriptions and bills: monthly on a given day, weekly, or every N days, with the same split options.
  - On the due date the expense books itself (marked ↻), through the morning job or when the app is opened, whichever
    comes first. Missed dates are caught up, and each occurrence is booked only once.
  - Pause one with *Aktywny*. Deleting one stops future bookings but keeps past ones.
- **Notes for the fridge** (*Karteczki*)
  - A line of text and/or a finger drawing in a rainbow of colours, in a thin or thick line, stuck to the kitchen panel
    with *Przyklej*.
  - The icon at the top shows how many notes are up. Take them down from the phone or from the panel.
- **Notifications**, turned on per phone in Settings
  - *When someone else adds something*: shopping (several items added in a row arrive as one notification listing them
    all), a new expense or a settle-up, a new calendar event, a new note.
  - *Morning summary at 8:00*: your events, chores due or overdue, and today's dinner. Nothing is sent on an empty day.
  - Tapping a notification opens the right screen, and a test button checks that notifications work.
- **Settings** (*Ustawienia*): your name and colour (shown everywhere), the calendar link, notifications, and how to add
  the app to the home screen.

### Kitchen panel on the tablet (`/panel`)

A landscape, full-screen dashboard in warm beige and cocoa brown, made to be read from across the kitchen and used with
a quick tap:

| By day | At night |
|:---:|:---:|
| <img src="docs/images/panel.png" alt="The kitchen panel: clock, weather, notes, today, shopping, chores and the month"> | <img src="docs/images/panel-night.png" alt="The night screen: a big clock, the date and the weather over slow waves"> |

- **Top bar**: a large clock and the date, the current weather (icon and temperature, from Open-Meteo), and optionally
  the next two buses from a nearby stop in minutes, like the board at the stop (live estimates, refreshed every 30 s).
- **Today**: notes from the phones at the top, as yellow sticky notes (tap one to see it large and take it down), then
  today's events, today's and tomorrow's dinner, and tomorrow's events.
- **Shopping**: the current list with a count. Tap to tick an item off, or add one from the field.
- **Chores**: overdue and today's chores. Tap, then confirm *Zrobione*, so a stray tap does nothing. This week's chores
  are listed below.
- **Month calendar**: a dot for each event and a ring on each chore's due day, in the person's colour, with public holidays
  circled. Tap a day for its list, or use ‹ › for other months. It returns to the current month after two minutes.
- **Always on**: the panel refreshes every 15 seconds and keeps the screen awake (Wake Lock API).
- **Night screen** from 22:30 to 7:00: a big clock, the date, the weather and the next buses on a dark background with
  slowly drifting waves. A tap brings the panel back, dimmed, until two minutes after the last touch, and the text
  shifts a few pixels every minute to spare the display.

[docs/tablet.md](docs/tablet.md) explains how to turn an old Android tablet into a kiosk for it.

### Behind the scenes

- **Live sync**: open apps check for changes every few seconds and reload only when something changed.
- **A scheduled job** books recurring expenses, sends the morning summaries and takes weekly backups.
- **Private by design**: only the listed household members can sign in, and the data lives in your own Cloudflare
  account.

## How it works

| | |
|---|---|
| Frontend | Plain HTML, CSS and JavaScript, **no build step**. A service worker keeps the app shell offline. |
| API | **Cloudflare Pages Functions** (`functions/`) |
| Database | **Cloudflare D1** (SQLite), with migrations in `migrations/` |
| Sign-in | **Cloudflare Access** (email + one-time code) in front of everything, plus an allowlist checked by the app itself |
| Scheduled jobs | A small **Cloudflare Worker** (`cron/`): recurring expenses, the morning summary, weekly backups |
| Sync | Clients poll a single version number every few seconds while on screen, and reload state when it changes |
| Push | Web Push with VAPID (`@block65/webcrypto-web-push`) |

All of it fits in Cloudflare's free plans for a household.

```
public/      the phone app (index.html, app.js, app.css) and the panel (panel.html, panel.js, panel.css), sw.js, manifests
functions/   api/ (the JSON API and its auth middleware), cal/ (the .ics feed)
lib/         auth (Access JWT + allowlist), dates, push, recurring expenses, backups, bus departures
migrations/  D1 schema
cron/        the scheduled Worker
tools/       backup download and restore
design/      icon, screenshot tool (headless Edge), demo data, VAPID key generator, push self-test
tablet/      scripts to debloat an Android tablet over adb
```

## Running it locally

```sh
npm install
cp wrangler.example.toml wrangler.toml
cp .dev.vars.example .dev.vars
npm run db:local      # create the local database
npm run dev           # http://localhost:8788
```

Locally there is no sign-in: you are the first address in `ALLOWED_EMAILS`. Add `?as=<another allowed email>` to the URL
to see the app as someone else (handy for testing balances and "who paid"). This shortcut only works on `localhost`: a
deployment without Access configured lets nobody in.

**Demo:** to look around with sample data instead of an empty app, run `npm run demo:db` once, then `npm run demo`,
and open http://localhost:8789 (the phone app) or http://localhost:8789/panel. It fills its own local database with
placeholder content ("Osoba A", "Przykładowy produkt 1" and so on, from `design/demo/seed.sql`), with every date
relative to today. The screenshots in this README come from it: `bash design/demo/screenshots.sh` retakes them all
(the bus departures in them are example data, since the demo has no real stop).

## Deploying

1. `npx wrangler login`
2. `npx wrangler d1 create keephouse` and put the printed `database_id` into `wrangler.toml`
3. `npm run db:remote`
4. `npx wrangler pages project create keephouse --production-branch main`, then `npm run deploy`
5. In the Cloudflare dashboard, open **Zero Trust → Access → Applications** and add a **Self-hosted** application:
   - domain: your `*.pages.dev` address, path empty, identity: **One-time PIN**
   - an **Allow** policy for the household's email addresses
   - a second application for the same domain with path `cal/` and a **Bypass** policy (calendar apps can't sign in;
     the feed is protected by a random token in its URL instead)
6. Put the application's **AUD tag** and your team domain (`<team>.cloudflareaccess.com`) into `wrangler.toml`, list the
   household in `ALLOWED_EMAILS`, and run `npm run deploy` again.

On a phone, open the address, sign in with the emailed code and add the app to the home screen.

**Notifications:** run `node design/vapid-keys.mjs` (it writes `.secrets/vapid.json`, which is git-ignored), put the
public key into both `wrangler.toml` files, and store the private key as a secret:
`npx wrangler pages secret put VAPID_PRIVATE_KEY --project-name keephouse`.

**Scheduled Worker:** `cp cron/wrangler.example.toml cron/wrangler.toml`, fill in the same values plus a KV namespace for
backups (`npx wrangler kv namespace create keephouse-backups`), set the same secret with
`npx wrangler secret put VAPID_PRIVATE_KEY -c cron/wrangler.toml`, then run `npx wrangler deploy -c cron/wrangler.toml`.

Later changes: `npm run deploy`. A schema change is a new file in `migrations/` plus `npm run db:remote`.

### Configuration

Everything lives in `[vars]` in `wrangler.toml` (git-ignored, copied from `wrangler.example.toml`):

| Variable | |
|---|---|
| `ALLOWED_EMAILS` | Comma-separated household members. The first one is you in local development. |
| `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` | Your Cloudflare Access team domain and application AUD tag. Leave them empty locally. |
| `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY` | Push notifications (the private key is a secret, see above). |
| `WEATHER_LAT`, `WEATHER_LON` | Optional: where the panel's weather comes from. |
| `ZKM_STOP_ID`, `ZKM_STOP_NAME` | Optional: live bus departures for a ZKM Gdynia stop ([stop ids](https://api.zdiz.gdynia.pl/pt/stops)). |

## Backups

1. **D1 Time Travel** (built in, 7 days on the free plan) restores the database to any point in time.
2. **Weekly snapshots**: the Worker saves every data table as JSON to KV each Monday and keeps the newest 12.
3. **A local copy**: `tools/backup-pull.ps1` downloads new snapshots and a full SQL export to `backups/` (git-ignored).
   `tools/snapshot-to-sql.mjs` turns a snapshot back into SQL for restoring.

## Costs

Free for a household: Pages Functions allow 100,000 requests a day, and D1 gives 5 million row reads and 100,000 writes a
day. The app polls only while it's open on screen. If a limit is ever hit, D1 stops answering until midnight UTC and
nothing is billed.

## Roadmap

Keephouse grows with the household that uses it: most features above started as a small daily annoyance. Next ideas,
roughly in order of how much they would open the project up:

- [ ] **Expenses for more than two people**: per-person balances and "who owes whom" simplification. The lists,
      calendar, chores and notes already work for any number of people.
- [ ] **Notifications to everyone else**, not just one partner, plus a configurable morning summary time.
- [ ] **English UI** (i18n), with a configurable time zone, first day of the week and public holiday set.
- [ ] **Other transit sources** for the panel, e.g. any city's GTFS-Realtime feed instead of ZKM Gdynia only.
- [ ] **Sign-in without Cloudflare Access** (passkeys or magic links) and a self-hosted option (Docker + SQLite).
- [ ] **A hosted demo** anyone can click through (local demo data is already in `design/demo/`).
- [ ] Tests and CI for the date, recurrence and balance logic.
- [ ] Panel widgets: rubbish collection days, birthdays, air quality, a photo frame for the night screen.
- [ ] Recipe import and a pantry ("what do we already have").
- [ ] Home Assistant integration, so the panel can show and control the home.

Ideas and pull requests are welcome.

## Fonts

The panel is designed around **Bogart** by Zetafonts, whose free release (CC BY-NC) doesn't allow redistribution, so
it isn't in this repository. If you have it, put `bogart-regular.woff2` and `bogart-black.woff2` into
`public/fonts/bogart/`. They are served only to signed-in users (`functions/fonts/bogart/_middleware.js`). Without
them the panel falls back to Georgia. The digits come from **Fraunces** (SIL Open Font License, included).

## License

[MIT](LICENSE). Fraunces is under the SIL Open Font License (`public/fonts/OFL-Fraunces.txt`).
