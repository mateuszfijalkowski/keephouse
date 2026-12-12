# Keephouse

**A shared household app for your phones, plus a kitchen dashboard on an old tablet.**

Shopping list, dinner plan, calendar, chores and shared expenses in one installable web app. Whatever one person
adds shows up on the other phones within seconds, and on a wall-mounted tablet in the kitchen that doubles as a clock,
a weather display and a fridge door for notes.

Keephouse started as a private app for a two-person household and has been in daily use there since. When an old
tablet turned up in a drawer, it became the kitchen panel: a quiet, always-on screen showing what's planned for today.

> The interface is in **Polish** (dates, public holidays and the time zone too). See [Roadmap](#roadmap) for what it
> would take to make it more universal.

## Features

### Phone app (installable PWA)

- **Shopping list** (*Zakupy*): quantities, tick off, clear what's bought. Items are grouped by shop department in
  walking order, guessed from the name. One-tap suggestions come from what you buy most often, and duplicates are
  skipped.
- **Dinner plan** (*Obiady*): a week at a time, with ingredients and notes. Ingredients for one day or the whole week go
  to the shopping list with one tap. Dinners cooked before bring their ingredients along, and *Dawno nie było* lists
  the ones you haven't had in a while.
- **Calendar** (*Kalendarz*): events for everyone or for one person, all-day or timed, with Polish public holidays
  computed (Easter-based ones included). It's also available as a subscribable `.ics` feed for the phone's own
  calendar.
- **Chores** (*Obowiązki*): one-off, on chosen weekdays, every N days or monthly. Ticking one moves it to its next date,
  and chores are grouped into overdue, today, this week and later.
- **Shared expenses** (*Rozliczenia*): who paid, split in half, an exact amount, or all for the other person. A running
  balance shows who owes whom, with one tap to settle up, plus a monthly total by category. A Splitwise replacement.
- **Recurring expenses**: rent, subscriptions and bills that book themselves on the due date. Missed dates are caught
  up, and each one is booked only once.
- **Notes** (*Karteczki*): a line of text and/or a finger drawing, pinned to the kitchen panel like a note on the fridge.
- **Push notifications**: when someone else adds something (a burst of shopping items becomes one notification), and an
  optional 8:00 morning summary of your day.
- **Personal colour and name**, shown on everything you add.

### Kitchen panel (`/panel`)

A landscape dashboard for an old tablet:

- a large clock and date, the current weather (Open-Meteo), and optionally the next buses from a nearby stop,
- three columns: **today** (notes, events, today's and tomorrow's dinner), **shopping** (tick off or add) and **chores**
  (confirm before marking done, so a stray tap does nothing),
- a month view with dots for events, rings for chores and circled public holidays,
- the screen kept awake with the Wake Lock API, and a dark **night screen** from 22:30 to 7:00 with slowly drifting waves
  and a slight shift every minute to spare the display.

[docs/tablet.md](docs/tablet.md) explains how to turn an old Android tablet into a kiosk for it.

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
design/      icon, screenshot tool (headless Edge), VAPID key generator, push self-test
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

Ideas, roughly in order of how much they would open the project up:

- [ ] **Expenses for more than two people**: per-person balances and "who owes whom" simplification. The lists,
      calendar, chores and notes already work for any number of people.
- [ ] **Notifications to everyone else**, not just one partner, plus a configurable morning summary time.
- [ ] **English UI** (i18n), with a configurable time zone, first day of the week and public holiday set.
- [ ] **Other transit sources** for the panel, e.g. any city's GTFS-Realtime feed instead of ZKM Gdynia only.
- [ ] **Sign-in without Cloudflare Access** (passkeys or magic links) and a self-hosted option (Docker + SQLite).
- [ ] **A demo mode** with seeded data, plus screenshots in this README.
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
