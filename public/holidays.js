// Keephouse: Polish public holidays (dni ustawowo wolne od pracy), shared by the phone app and the panel. Fixed dates plus the
// ones that move with Easter (Gregorian computus); Wigilia has been a day off since 2025.
'use strict';

function easterSunday(y) {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(y, month - 1, day);
}

const holidayYears = new Map();

/** Map of 'YYYY-MM-DD' → name for one year. */
function holidaysOf(y) {
  if (holidayYears.has(y)) return holidayYears.get(y);
  const easter = easterSunday(y);
  const after = (days) => new Date(easter + days * 86_400_000).toISOString().slice(0, 10);
  const map = new Map([
    [`${y}-01-01`, 'Nowy Rok'],
    [`${y}-01-06`, 'Trzech Króli'],
    [after(0), 'Wielkanoc'],
    [after(1), 'Poniedziałek Wielkanocny'],
    [`${y}-05-01`, 'Święto Pracy'],
    [`${y}-05-03`, 'Święto Konstytucji 3 Maja'],
    [after(49), 'Zielone Świątki'],
    [after(60), 'Boże Ciało'],
    [`${y}-08-15`, 'Wniebowzięcie NMP'],
    [`${y}-11-01`, 'Wszystkich Świętych'],
    [`${y}-11-11`, 'Narodowe Święto Niepodległości'],
    ...(y >= 2025 ? [[`${y}-12-24`, 'Wigilia']] : []),
    [`${y}-12-25`, 'Boże Narodzenie'],
    [`${y}-12-26`, 'Drugi dzień Bożego Narodzenia'],
  ]);
  holidayYears.set(y, map);
  return map;
}

/** The holiday's name on a 'YYYY-MM-DD' date, or null. */
const holidayOn = (date) => holidaysOf(Number(date.slice(0, 4))).get(date) || null;
