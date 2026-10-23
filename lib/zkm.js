// The next departures from one bus stop, from ZKM Gdynia's open data (otwartedane.gdynia.pl, Tristar system): the same
// estimates as the board at the stop. /pt/delays has the trips due soon at one stop; /pt/routes maps their routeId to
// the line number people know, and changes rarely, so it is kept for a day.

const API = 'https://api.zdiz.gdynia.pl/pt';
export const STOP_ID = 0;                // your stop: its stopId from api.zdiz.gdynia.pl/pt/stops

let lines = null;
let linesAt = 0;

async function lineNames() {
  if (lines && Date.now() - linesAt < 86_400_000) return lines;
  const res = await fetch(`${API}/routes`);
  if (res.ok) {
    lines = new Map((await res.json()).map((r) => [r.routeId, r.routeShortName]));
    linesAt = Date.now();
  }
  return lines || new Map();
}

/** [{line, headsign, time: 'HH:MM' (estimated), realtime}] in the order ZKM gives them (soonest first). */
export async function departures() {
  const [names, res] = await Promise.all([
    lineNames().catch(() => new Map()),
    fetch(`${API}/delays?stopId=${STOP_ID}`, { cf: { cacheTtl: 15 } }),
  ]);
  if (!res.ok) throw new Error(`ZKM ${res.status}`);
  const data = await res.json();
  return (data.delay || []).map((d) => ({
    line: names.get(d.routeId) || '',
    // "Gdynia Dworzec Gł. PKP 09" → "Dworzec Gł. PKP": the trailing number is the platform, the city is ours anyway.
    headsign: String(d.headsign || '').replace(/\s+\d{1,2}$/, '').replace(/^Gdynia\s+/, ''),
    time: d.estimatedTime,
    realtime: d.status === 'REALTIME',
  })).filter((d) => /^\d{2}:\d{2}$/.test(d.time));
}
