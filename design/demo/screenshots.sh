#!/usr/bin/env bash
# Retakes every screenshot in docs/images from the demo (npm run demo:db, then npm run demo, in another terminal).
# Needs Microsoft Edge (design/shot.mjs). The bus departures are example data put into the page just for the picture,
# since the demo has no real stop.
set -euo pipefail
cd "$(dirname "$0")/../.."
URL=${URL:-http://localhost:8789}
OUT=docs/images
mkdir -p "$OUT"

for tab in zakupy obiady kalendarz obowiazki rozliczenia; do
  SCALE=2 WAIT=3000 node design/shot.mjs "$URL/#$tab" "$OUT/phone-$tab.png" 390 844
done
SCALE=2 WAIT=3000 EVAL='openNotes()' node design/shot.mjs "$URL/#zakupy" "$OUT/phone-karteczki.png" 390 844
SCALE=2 WAIT=3000 EVAL='openSettings()' node design/shot.mjs "$URL/#zakupy" "$OUT/phone-ustawienia.png" 390 844

# Example departures, a few and a dozen minutes from now.
DEPS='S.panel.stop = { name: "Przykładowy przystanek" };
const at = (m) => new Date(Date.now() + m * 60000).toTimeString().slice(0, 5);
deps = [{ line: "100", headsign: "Kierunek A", time: at(4), realtime: true },
        { line: "200", headsign: "Kierunek B", time: at(12), realtime: true }];'
SCALE=1.5 WAIT=4000 EVAL="$DEPS renderDeps();" node design/shot.mjs "$URL/panel" "$OUT/panel.png" 1280 800
# The night screen: a time zone where it is night now, and no recent touch.
SCALE=1.5 WAIT=4000 TZ_OVERRIDE=${NIGHT_TZ:-Asia/Shanghai} EVAL="$DEPS lastTouch = 0; tick();" \
  node design/shot.mjs "$URL/panel" "$OUT/panel-night.png" 1280 800

HERO="file:///$(cd design/demo && pwd -W 2>/dev/null || pwd)/hero.html"
SCALE=1.25 WAIT=1500 node design/shot.mjs "$HERO" "$OUT/hero.png" 1600 900
