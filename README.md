# Dom

Our household app for two: **shopping list, dinner plan, calendar, chores and shared expenses** (instead of Splitwise),
on the iPhone as an app pinned to the home screen. Changes show up on the other phone within a few seconds.

Stack: plain HTML/CSS/JS (no build step) on **Cloudflare Pages**, the API in **Pages Functions**, data in **D1**
(SQLite), sign-in through **Cloudflare Access** (email + one-time code, only our addresses). All on free plans.

| Path | What |
|---|---|
| `public/` | The app: `index.html`, `app.css`, `app.js`, `sw.js` (offline shell), `manifest.webmanifest`, `icons/` |
| `functions/api/` | The JSON API (`[[path]].js`) and the auth check in front of it (`_middleware.js`) |
| `functions/cal/[token].js` | The calendar as an `.ics` feed for the iPhone Calendar app |
| `lib/` | `auth.js` (Access JWT check + allowlist), `dates.js` (Warsaw dates, chore recurrence) |
| `migrations/` | D1 schema |
| `design/` | Icon source, `shot.mjs` (iPhone-size screenshots through headless Edge), VAPID key tool, push self-test |
| `cron/` | The `dom-cron` Worker: recurring expenses, the 8:00 summary, the weekly backup |
| `tools/` | `backup-pull.ps1` (copy backups to this PC), `snapshot-to-sql.mjs` (restore a snapshot) |
| `tablet/` | The Huawei MediaPad T5: backup, debloat and restore scripts (see below) |

## Running it locally

```powershell
npm install
npm run db:local      # create the local database
npm run dev           # http://localhost:8788
```

Locally there is no sign-in: you are the first address in `ALLOWED_EMAILS`. `.dev.vars` adds a test second person;
open `http://localhost:8788/?as=druga.osoba@test.local` to see the app as them (balance, "who paid" and so on).
Outside localhost this shortcut is off: without Access configured, nobody gets in.

Screenshots at iPhone size: `node design/shot.mjs "http://localhost:8788/#zakupy" design/shots/zakupy.png`.

## Features

- **Zakupy:** add with a quantity, tick off, "Wyczyść" clears what's bought; the coloured dot shows who added it. Adding
  something already on the list (any case) is skipped. Under the field, things put on the list in the last 14 days (most
  often first, from `shopping_history`) that aren't on it now: one tap adds them. They take at most two rows, ending with
  "Więcej": everything ever put on the list (not only the last 14 days), by department, to put back with a tap. The list is grouped by shop department in walking
  order (vegetables, bread, dairy, meat, frozen, pantry, breakfast, sweets, drinks, household, toiletries, other),
  guessed from the name by `public/aisles.js`: add a stem there when something lands in "Inne".
- **Obiady:** a week at a time; per day a dinner, its ingredients (one per line) and a note. "Dodaj składniki do zakupów"
  for one day or the whole week (skipping what's already on the list). Typing a dinner cooked before brings its
  ingredients with it. Under the week, **"Dawno nie było"**: dinners not cooked for over two weeks (nor
  planned since), longest ago first; tapping one plans it, with its ingredients, on the first free day or a chosen one.
- **Kalendarz:** events for both of us or one person, all-day or with times; public holidays in the next 6 weeks are listed too. Settings → "Subskrybuj w aplikacji
  Kalendarz" adds it to the iPhone's own Calendar (events and chores, refreshed hourly).
- **Obowiązki:** one-off, on chosen weekdays, every N days or monthly on a day ("rachunek za prąd do 10."). Ticking one
  moves it to its next date; done early, it doesn't skip a turn. Grouped into overdue / today / this week / later.
- **Rozliczenia:** each expense has who paid, and "po połowie", **"kwotowo"** (the exact part of the one who didn't pay;
  the sheet shows both parts as you type) or "całość za drugą osobę". The balance says who owes whom; "Rozlicz" records
  the payback (BLIK etc.) and zeroes it. Monthly total of shared spending by category.
- **Wydatki cykliczne** (rent, subscriptions, bills): monthly on a day, weekly or every N days, with the same split
  options. On the date the expense appears by itself (marked ↻), booked by the morning Worker or when the app opens,
  whichever is first; missed dates are caught up, each occurrence only once. Pause with "Aktywny"; deleting stops only
  future ones.
- **Karteczki** (the note icon at the top, with how many are up): a line of text and/or a finger drawing (the colour
  button unfolds the rainbow) for the kitchen panel, like a note on the fridge; the other person gets a notification. Taken down here or on the panel. A
  drawing is stored as strokes on a 600x400 grid (`public/notes.js` draws and shows them; the API keeps only valid
  colours and points).
- **Ustawienia:** your name and colour (shown everywhere), the calendar link, notifications.

Look: "Noc i neonowa limonka", always dark: near-black green, neon lime `#A3FF12` for actions and titles, hot pink for
section titles and money owed (variables at the top of `app.css`, contrast checked to WCAG AA).

## Kitchen panel (tablet)

`/panel` (`public/panel.html`, `panel.css`, `panel.js`): a landscape view for the Huawei tablet with the clock, the
weather (Open-Meteo), the next two buses from a chosen stop in minutes, like the board at the stop
(`lib/zkm.js` through `/api/departures`: ZKM Gdynia's open data, `api.zdiz.gdynia.pl/pt/delays?stopId=<STOP_ID>`, the
same Tristar estimates as the stop's board), and three columns: today (notes from the phones on top as yellow sticky notes, tap
one to see it large and take it down; events, dinner today and tomorrow, tomorrow's events),
shopping (tap to tick off, a field to add) and chores (overdue and today; tap, then confirm "Zrobione", so a stray tap does nothing; this week below), and under them the month: a dot per event and a ring per chore's due day in the person's colour, public holidays circled (no fill; `public/holidays.js`, the statutory days off including Wigilia since 2025, Easter-based ones computed); tap a day for its list, ‹ › for other months (back to the current one after 2 minutes). It polls
every 15 s, keeps the screen on (Wake Lock) while open, and from 22:30 to 7:00 shows a dark night screen: a big clock, the date, weather and the next buses over slowly drifting waves (a tap brings the panel back, dimmed, until 2 minutes after the last touch; the text shifts a few pixels each minute). Palette: soft beige `#E8D8C3` with cocoa
brown `#6B4F3A` (variables at the top of `panel.css`; text contrast checked to WCAG AA). Type: Bogart Regular, with
only the three column titles in Bogart Black; the weather shows only the icon and the temperature.

Font: Bogart Family by Zetafonts - http://www.zetafonts.com/collection/5215 (CC BY-NC: the free personal-use release,
licence in `design/LICENSE-Bogart-CC-BY-NC.pdf`; files in `public/fonts/bogart/`, served only after the auth check in
`functions/fonts/bogart/_middleware.js`, since the licence forbids passing them on). That release draws the Zetafonts
logo instead of digits, so digits and the colon come from Fraunces (SIL OFL) with its "soft" axis at maximum
(`public/fonts/panel-fonts.css`). With the paid licence, real Bogart digits would just mean dropping the `Dom Digits`
face.

On the tablet: sign in once in Chrome at `/panel`, then ⋮ → "Dodaj do ekranu głównego" → **Zainstaluj** (not
"Utwórz skrót"); it then opens full screen and locked to landscape (`panel.webmanifest`). Both manifests are linked
with `crossorigin="use-credentials"`: without it Chrome fetches them without the Access cookie, gets the login page,
and can only make a plain bookmark that opens with the browser bar. `design/installability.mjs` asks Chrome on the
tablet (over `adb forward`) why a page isn't installable.

## Notifications

Web Push to the app installed on the home screen (iOS 16.4+; Safari tabs can't receive pushes). Each person turns them
on per phone in Settings and chooses:

- **Gdy druga osoba coś doda:** shopping (several items in a row become one notification: each addition waits 15 s
  and only the last one sends, listing them all), a new expense or settling up, a new calendar event.
- **Poranne podsumowanie o 8:00:** that person's events, chores due or overdue, and today's dinner; nothing is sent on
  an empty day. Sent by the separate Worker `cron/` (Pages Functions have no schedules), which runs at 06:00 and 07:00
  UTC and only sends on the run that is 8:00 in Warsaw.

Encryption and VAPID signing: `@block65/webcrypto-web-push`, called from `lib/push.js`. `design/push-selftest.mjs`
encrypts a message with the real keys, decrypts it as a browser would and checks the signature, without a phone.

Keys: `node design/vapid-keys.mjs` made `.secrets/vapid.json` (never committed). The public key is in both
`wrangler.toml` files; the private key is a secret in both projects, set from stdin:
`wrangler pages secret put VAPID_PRIVATE_KEY --project-name dom` and `wrangler secret put VAPID_PRIVATE_KEY -c cron/wrangler.toml`.
New keys mean every phone has to turn notifications on again.

Deploying the Worker after changes: `npx wrangler deploy -c cron/wrangler.toml`.

## Deploying (once)

1. `npx wrangler login`
2. `npx wrangler d1 create dom` → put the printed `database_id` into `wrangler.toml`
3. `npm run db:remote`
4. `npx wrangler pages project create dom --production-branch main`, then `npm run deploy`
5. Cloudflare dashboard → Zero Trust (free plan) → Access → Applications → **Self-hosted**:
   - domain: the `*.pages.dev` address of the project, path empty; identity: **One-time PIN**
   - policy "Nas dwoje": **Allow**, Emails = our two addresses; session duration e.g. 1 month
   - a second application for the same domain with path `cal/` and a **Bypass** policy for Everyone (the Calendar app
     can't sign in; the feed is protected by the random token in its URL instead)
   - copy the application's **AUD tag** and the team domain (`<team>.cloudflareaccess.com`)
6. Put both into `[vars]` in `wrangler.toml` (`ACCESS_AUD`, `ACCESS_TEAM_DOMAIN`), add the second address to
   `ALLOWED_EMAILS`, and `npm run deploy` again.

On the iPhone: open the address in Safari, sign in with the code from the email, then Share → "Do ekranu początkowego".

Later changes: edit, then `npm run deploy`; a schema change is a new file in `migrations/` plus `npm run db:remote`.

## Backups

Three layers, all free:

1. **D1 Time Travel** (built in, 7 days on the free plan): undo the last days in place,
   `npx wrangler d1 time-travel restore dom --timestamp=<unix seconds>`.
2. **Weekly snapshot to KV** (Mondays 02:30 UTC, by `dom-cron`, `lib/backup.js`): all data tables as JSON in the KV
   namespace `dom-backups`, newest 12 kept (about three months). Push subscriptions are not included (turn
   notifications on again after a restore).
3. **On this PC:** `powershell -ExecutionPolicy Bypass -File tools\backup-pull.ps1` downloads every snapshot not here
   yet to `backups\kv\` and makes a full SQL export `backups\dom-<date>.sql`. Run it every few weeks (or add it to Task
   Scheduler); it is the copy that survives losing the Cloudflare account. `backups\` is git-ignored.

Restoring a snapshot: `node tools/snapshot-to-sql.mjs backups/kv/<file>.json > restore.sql`, then
`npx wrangler d1 execute dom --remote --file restore.sql` (it replaces the data; run `backup-pull.ps1` first so the
current state is saved too). A full export restores into an empty database with `wrangler d1 execute --file`.

## Costs

Free for two people: Workers/Pages Functions allow 100 000 requests a day and D1 5 million row reads, 100 000 writes and
5 GB a day/total. The app polls one number every 4 s only while it is open on screen. Past a limit D1 just stops
answering until midnight UTC; nothing is billed. Weather and the calendar feed cost nothing either.

## The tablet (Huawei MediaPad T5, AGS2-W09, Android 8 / EMUI 8)

`tablet/backup/` holds the state before any change; `tablet/tools/disable.ps1` disabled 25 packages (Huawei
telemetry, the Facebook service, app-suggestion folder, games/reader/tips, HiCare, Huawei browser and maps, Huawei
cloud and backup, eBay stub, Play Music, Play Movies, Google Photos). Nothing was uninstalled; our own apps stayed.
`tablet/tools/restore.ps1` re-enables everything (or `-Only <package>`). Its security patches stopped in 2020, so it is
a kitchen panel, not a device for banking or the main mailbox.
