// Keephouse: notes ("karteczki"), shared by the phone app and the kitchen panel. A drawing is strokes on a 600x400 grid
// (migrations/0005); here it becomes SVG for showing, and on the phone a canvas to draw one with a finger.
'use strict';

const NOTE_W = 600;
const NOTE_H = 400;
// Espresso, the rainbow and pink. Yellow is a deep gold so it still shows on the yellow note.
const PEN_COLORS = [
  ['#3A2A1E', 'brązowy'], ['#E53935', 'czerwony'], ['#FB8C00', 'pomarańczowy'], ['#D9A400', 'żółty'], ['#43A047', 'zielony'],
  ['#1E88E5', 'niebieski'], ['#283593', 'granatowy'], ['#8E24AA', 'fioletowy'], ['#EC407A', 'różowy'],
];

// A smooth line through the points (quadratic curves through the midpoints); a single point becomes a dot.
function strokePath(p) {
  if (p.length < 4) return `M${p[0]} ${p[1]}l0.1 0`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
  return `${d}L${p[p.length - 2]} ${p[p.length - 1]}`;
}

/** The drawing as an <svg> string (empty when there is none). Colours and numbers are checked again here. */
function noteSvg(json, cls = 'note-drawing') {
  let d;
  try { d = typeof json === 'string' ? JSON.parse(json) : json; } catch { return ''; }
  if (!d || !Array.isArray(d.s) || !d.s.length) return '';
  const paths = d.s.map((s) => {
    const p = (Array.isArray(s.p) ? s.p : []).map(Number).filter(Number.isFinite);
    if (p.length < 2) return '';
    const c = /^#[0-9a-f]{6}$/i.test(s.c) ? s.c : PEN_COLORS[0][0];
    return `<path d="${strokePath(p)}" stroke="${c}" stroke-width="${Math.min(60, Number(s.w) || 6)}"/>`;
  }).join('');
  return `<svg class="${cls}" viewBox="0 0 ${NOTE_W} ${NOTE_H}" fill="none" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Rysunek">${paths}</svg>`;
}

/** Finger drawing on a <canvas> (CSS sets its size, 3:2). value() is the JSON the API takes, '' when empty. */
function drawPad(canvas) {
  const strokes = [];
  let color = PEN_COLORS[0][0];
  let width = 8;
  let current = null;
  const ctx = canvas.getContext('2d');
  const clamp = (n, max) => Math.round(Math.min(max, Math.max(0, n)));
  const toGrid = (e) => {
    const r = canvas.getBoundingClientRect();
    return [clamp(((e.clientX - r.left) / r.width) * NOTE_W, NOTE_W), clamp(((e.clientY - r.top) / r.height) * NOTE_H, NOTE_H)];
  };
  const redraw = () => {
    ctx.setTransform(canvas.width / NOTE_W, 0, 0, canvas.height / NOTE_H, 0, 0);
    ctx.clearRect(0, 0, NOTE_W, NOTE_H);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of strokes) {
      ctx.strokeStyle = s.c;
      ctx.lineWidth = s.w;
      ctx.stroke(new Path2D(strokePath(s.p)));
    }
  };
  const fit = () => {
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.round(r.width * (devicePixelRatio || 1));
    canvas.height = Math.round(r.height * (devicePixelRatio || 1));
    redraw();
  };
  canvas.addEventListener('pointerdown', (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch { /* keeps drawing without capture */ }
    current = { c: color, w: width, p: toGrid(e) };
    strokes.push(current);
    redraw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!current) return;
    const [x, y] = toGrid(e);
    const n = current.p.length;
    if (Math.hypot(x - current.p[n - 2], y - current.p[n - 1]) < 3) return;   // keeps the stroke small
    current.p.push(x, y);
    redraw();
  });
  const end = () => { current = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  fit();
  return {
    setColor: (c) => { color = c; },
    setWidth: (w) => { width = w; },
    undo: () => { strokes.pop(); redraw(); },
    clear: () => { strokes.length = 0; redraw(); },
    value: () => (strokes.length ? JSON.stringify({ s: strokes }) : ''),
  };
}
