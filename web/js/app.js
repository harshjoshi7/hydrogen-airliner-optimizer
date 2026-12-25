// The page: scrolling looks into the hydrogen aircraft and lines it up with its kerosene twin; then both follow the reader's mission.
import { LHV } from './model.js';
import { AircraftScene } from './scene.js';
import { verdict } from './verdict.js';

const $ = id => document.getElementById(id);
const LB = 0.45359237, FT = 0.3048;
const EXAMPLES = {
  '130 seats, 1,500 nmi': { pax: 130, range: 1500 },
  '200 seats, 3,000 nmi': { pax: 200, range: 3000 },
  '400 seats, 5,500 nmi': { pax: 400, range: 5500 },
};
const BASE = { M: 0.85, field: 2450, tank: 100, foam: 100 };
const SLIDERS = {
  pax: v => v, range: v => `${(+v).toLocaleString('en')} nmi (${Math.round(v * 1.852).toLocaleString('en')} km)`, M: v => (+v).toFixed(2),
  field: v => `${(+v).toLocaleString('en')} m`, tank: v => `${v}%`, foam: v => `${v}%`,
};
// Printed block fuel of the Lockheed designs: seats, range nmi, fuel, lb
const PRINTED = [[130, 1500, 'LH2', 5061], [130, 1500, 'JetA', 13645], [200, 3000, 'LH2', 17028], [200, 3000, 'JetA', 50076],
  [400, 3000, 'LH2', 28000], [400, 3000, 'JetA', 82400], [400, 5500, 'LH2', 52851], [400, 5500, 'JetA', 165591]];

const num = (v, d = 0) => v.toLocaleString('en', { minimumFractionDigits: d, maximumFractionDigits: d });
const MAIN = [
  ['energy per seat, per km', a => `${num(a.energy)} kJ`],
  ['at take-off', a => `${num(a.gross * LB / 1000, 1)} t`],
  ['trip fuel', a => `${num(a.block_fuel * LB / 1000, 1)} t`],
  ['length', a => `${num(a.length * FT, 1)} m`],
  ['wing span', a => `${num(a.span * FT, 1)} m`],
];
const ROWS = [
  ['Operating empty weight, t', a => num(a.owe * LB / 1000, 1)],
  ['Reserve fuel, t', a => num((a.mission_fuel - a.block_fuel) * LB / 1000, 1)],
  ['Boiled off in flight, t', a => a.fuel === 'LH2' ? num(a.boil_off * LB / 1000, 2) : '–'],
  ['Tanks and foam, t', a => a.fuel === 'LH2' ? num((a.groups.tanks + a.groups.insulation) * LB / 1000, 1) : '–'],
  ['Foam thickness, mm', a => a.fuel === 'LH2' ? num(a.foam_ft * FT * 1000) : '–'],
  ['Lift-to-drag ratio', a => num(a.LD, 1)],
  ['Wing area, m²', a => num(a.S * FT * FT)],
  ['Wing aspect ratio', a => num(a.AR, 1)],
  ['Cruise altitude, m', a => num(a.h * FT)],
  ['Engine thrust, kN', a => `${a.engines} × ${num(a.thrust * 4.4482216 / 1000)}`],
  ['Runway needed, m', a => num(a.field * FT)],
];

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, scene = new AircraftScene($('canvas'));
if (!scene.renderer) { $('no3d').hidden = false; document.body.classList.add('no3d'); }
const worker = new Worker('js/worker.js', { type: 'module' });
let id = 0, curve = [], current = null, timer = 0;

const settings = () => ({
  pax: +$('pax').value, range: +$('range').value, M: +$('M').value, field: $('field').value / FT,
  tank: $('tank').value / 100, foam: $('foam').value / 100, goal: document.querySelector('[name=goal]:checked').value,
});

function labels() { for (const [k, f] of Object.entries(SLIDERS)) { $(k + '_o').value = f($(k).value); $(k).setAttribute('aria-valuetext', f($(k).value)); } }

function request() {
  labels();
  $('rows').className = 'busy';
  clearTimeout(timer);
  timer = setTimeout(() => { curve = []; worker.postMessage({ id: ++id, ...settings() }); }, 60);
}

const tonnes = lb => num(lb * LB / 1000, 1) + ' t';
function results({ LH2, JetA }) {
  morph = { from: shown, to: { LH2, JetA }, t: shown ? 0 : 1 }; current = { LH2, JetA };
  const range = +$('range').value, [head, more] = verdict(LH2, JetA, range);
  $('verdict').textContent = head.replace(/\.$/, '');
  $('caution').textContent = more;
  $('farSay').textContent = `${range.toLocaleString('en')} nautical miles: ${head[0].toLowerCase()}${head.slice(1)}`;
  $('rows').className = '';
  judge(LH2, JetA);
  const pair = [['Energy per seat, per km', a => a.energy, v => `${num(v)} kJ`], ['Weight at take-off', a => a.gross, tonnes], ['Fuel for the trip', a => a.block_fuel, tonnes]];
  $('bars').innerHTML = pair.map(([n, f, t]) => { const v = [LH2, JetA].map(a => (a ? f(a) : 0)), top = Math.max(...v) || 1; return `<div><p>${n}</p>${v.map((x, i) => `<div class="bar ${i ? 'warm' : 'cold'}"><i style="width:${x / top * 100}%"></i>${x ? t(x) : 'none'}</div>`).join('')}</div>`; }).join('');
  $('rows').innerHTML = ROWS.map(([name, f]) => `<tr><th scope="row">${name}</th><td>${LH2 ? f(LH2) : '–'}</td><td>${JetA ? f(JetA) : '–'}</td></tr>`).join('');
  $('main_rows').innerHTML = MAIN.map(([name, f]) => `<div><dt>${name}</dt><dd class="cold">${LH2 ? f(LH2) : '–'}</dd><dd class="warm">${JetA ? f(JetA) : '–'}</dd></div>`).join('');
  if (LH2) {
    const seats = $('pax').value, nmi = range.toLocaleString('en');
    $('intro').textContent = `${seats} people, ${nmi} nautical miles, ${num(LH2.length * FT)} metres long. The numbers come from a sizing model checked against NASA and Lockheed studies.`;
    $('tank1').textContent = `Hydrogen has to stay liquid, so it cannot go in the wings. It sits in insulated tanks in front of the cabin and behind it, under ${num(LH2.foam_ft * FT * 1000)} mm of foam.`;
    $('tank2h').textContent = `${tonnes(LH2.mission_fuel).replace(' t', ' tonnes')} of fuel`;
    $('tank2').textContent = JetA ? `The kerosene aircraft carries ${tonnes(JetA.mission_fuel).replace(' t', ' tonnes')} for the same trip. Hydrogen is light, but it needs ${num(LH2.tank_volume * FT ** 3)} m³ of tank.` : `It needs ${num(LH2.tank_volume * FT ** 3)} m³ of tank.`;
  }
}

// ---- airline orders: conditions the hydrogen aircraft has to meet ----
const metres = v => Math.round(v * FT * 10) / 10;
const ORDERS = [
  ['Island airline', 'Short runways and small airports.', [['150 seats or more', s => s.pax >= 150], ['2,000 nmi or more', s => s.range >= 2000], ['runway of 1,900 m or less', s => s.field * FT <= 1900.5], ['wing span within 36 m', (s, a) => metres(a.span) <= 36, a => `${num(a.span * FT, 1)} m`]]],
  ['Ocean airline', 'Far, thrifty, and it has to fit the gate.', [['300 seats or more', s => s.pax >= 300], ['6,000 nmi or more', s => s.range >= 6000], ['at most 725 kJ per seat, per km', (s, a) => Math.round(a.energy) <= 725, a => `${num(a.energy)} kJ`], ['wing span within 52 m', (s, a) => metres(a.span) <= 52, a => `${num(a.span * FT, 1)} m`]]],
  ['The sceptics', 'They fly kerosene and want a clear reason to change.', [['12% less energy than kerosene', (s, a, k) => k && Math.round(100 * (1 - a.energy / k.energy)) >= 12, (a, k) => (k ? `${num(100 * (1 - a.energy / k.energy), 1)}%` : 'no kerosene aircraft')], ['at most 200 t at take-off', (s, a) => a.gross * LB <= 200000, a => tonnes(a.gross)], ['today’s tank and foam weights', s => s.tank === 1 && s.foam === 1]]],
];
const wins = new Set((() => { try { return JSON.parse(localStorage.getItem('hydrogen-orders') || '[]'); } catch { return []; } })());
let order = -1;
ORDERS.forEach(([name], i) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name }); b.setAttribute('aria-pressed', 'false'); b.classList.toggle('won', wins.has(i));
  b.onclick = () => { order = order === i ? -1 : i; $('yours').classList.toggle('playing', order >= 0); [...$('orderNames').children].forEach((o, n) => o.setAttribute('aria-pressed', n === order)); judge(current?.LH2, current?.JetA); }; $('orderNames').append(b);
});
function judge(a, k) {
  if (order < 0) { $('wish').textContent = wins.size === ORDERS.length ? 'You won all three orders.' : 'Win an order: pick an airline and design what it asks for.'; $('wants').innerHTML = ''; return; }
  const s = settings(), [, about, wants] = ORDERS[order], met = wants.map(w => !!a && !!w[1](s, a, k)), won = met.every(Boolean);
  $('wants').innerHTML = wants.map(([text, , now], i) => `<li class="${met[i] ? 'ok' : ''}">${text}${now && a ? ` (now ${now(a, k)})` : ''}</li>`).join('');
  $('wish').textContent = won ? 'They signed. The order is yours.' : about;
  if (won && !wins.has(order)) { wins.add(order); $('orderNames').children[order].classList.add('won'); try { localStorage.setItem('hydrogen-orders', JSON.stringify([...wins])); } catch { /* private window: not kept */ } }
}
judge();

function chart() {
  const s = settings(), seats = s.pax <= 160 ? 130 : s.pax <= 260 ? 200 : 400;
  const dots = PRINTED.filter(p => p[0] === seats).map(([n, R, f, lb]) => [R, lb * LB * LHV[f] * 1000 / (n * R * 1.852), f]);
  const all = [...curve.flatMap(c => [c.energy.LH2, c.energy.JetA]), ...dots.map(d => d[1]), current?.LH2?.energy, current?.JetA?.energy].filter(Boolean);
  if (!all.length) return;
  const lo = Math.floor((Math.min(...all) - 25) / 100) * 100, hi = Math.min(Math.ceil(Math.max(...all) / 100) * 100, lo + 1600);
  const near = curve.find(c => c.range === 2500)?.energy, higher = near && near.LH2 > near.JetA ? 'LH2' : 'JetA';
  const svg = $('chart'), W = svg.clientWidth || 640, H = svg.clientHeight || 300, L = 50, R = W - 16, B = H - 48, T = 34;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const X = r => L + (R - L) * r / 7000, Y = e => B - (B - T) * (e - lo) / (hi - lo), out = [];
  const step = hi - lo > 800 ? 400 : hi - lo > 400 ? 200 : 100;
  for (let e = lo; e <= hi; e += step) out.push(`<path d="M${L} ${Y(e)}H${R}" stroke="${e === lo ? '#06264f' : '#d3e2ee'}"/><text x="${L - 8}" y="${Y(e) + 5}" text-anchor="end">${num(e)}</text>`);
  for (let r = W < 480 ? 2000 : 1000; r <= 7000; r += W < 480 ? 2000 : 1000) out.push(`<text x="${X(r)}" y="${B + 21}" text-anchor="${r === 7000 ? 'end' : 'middle'}">${r.toLocaleString('en')}</text>`);
  out.push(`<text x="0" y="14">kJ per seat, per km</text><text x="${R}" y="${H - 5}" text-anchor="end">Range, nautical miles</text>`);
  out.push(`<path d="M${X(s.range)} ${T}V${B}" stroke="#06264f" stroke-dasharray="3 5"/><text x="${X(s.range) + (s.range > 5200 ? -8 : 8)}" y="${T + 6}" text-anchor="${s.range > 5200 ? 'end' : 'start'}">your range</text>`);
  for (const [f, colour, dark, name] of [['LH2', '#1b86c6', '#0f5c8c', 'Hydrogen'], ['JetA', '#e87400', '#9a4600', 'Kerosene']]) {
    const pts = curve.filter(c => c.energy[f] && c.energy[f] <= hi).map(c => [X(c.range), Y(c.energy[f])]);
    if (pts.length > 1) out.push(`<path d="M${pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="${colour}" stroke-width="4" stroke-linejoin="round"/>`);
    const at = pts.length > 5 ? pts.reduce((a, b) => (Math.abs(b[0] - X(2700)) < Math.abs(a[0] - X(2700)) ? b : a)) : null, above = f === higher;
    if (at) out.push(`<text x="${at[0]}" y="${at[1] + (above ? -14 : 26)}" text-anchor="middle" style="fill:${dark};font-weight:800;font-size:18px">${name}</text>`);
    for (const d of dots.filter(q => q[2] === f)) out.push(`<circle cx="${X(d[0])}" cy="${Y(d[1])}" r="6.5" fill="#fff" stroke="${colour}" stroke-width="3"><title>Printed design, ${seats} seats: ${num(d[1])} kJ per seat-km</title></circle>`);
  }
  out.push(`<circle cx="${X(s.range)}" cy="${B}" r="13" fill="#0068c4" stroke="#fff" stroke-width="4"/>`);
  svg.innerHTML = out.join('');
}

worker.onmessage = ({ data: m }) => {
  if (m.id !== id) return;
  if (m.range) curve.push(m); else results(m);
  chart();
};
worker.onerror = () => { $('verdict').textContent = 'The calculation failed to start. Reload the page.'; };

for (const [name, e] of Object.entries(EXAMPLES)) {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
  b.onclick = () => example(e);
  $('presets').append($('presets').children.length ? ', ' : '', b);
}
function example(e) {
  for (const [k, v] of Object.entries({ ...BASE, ...e })) $(k).value = v;
  request();
}
for (const k of Object.keys(SLIDERS)) $(k).oninput = request;
document.querySelectorAll('[name=goal]').forEach(r => { r.onchange = request; });
let pulling = false;
const pick = e => { const b = $('chart').getBoundingClientRect(), v = Math.round(7000 * (e.clientX - b.left - 50) / (b.width - 66) / 100) * 100, r = Math.max(500, Math.min(7000, v)); if (r !== +$('range').value) { $('range').value = r; request(); chart(); } };
$('chart').onpointerdown = e => { pulling = true; $('chart').setPointerCapture(e.pointerId); pick(e); }; $('chart').onpointermove = e => { if (pulling) pick(e); }; $('chart').onpointerup = $('chart').onpointercancel = () => { pulling = false; };

// ---- the scroll: where the camera stands along the page ----
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
const spot = {}, hand = { az: 0, el: 0, v: 0, on: false }, caps = [...document.querySelectorAll('.cap')];
let W = 1, H = 1, views = [], pos = scrollY, before = performance.now(), shown = null, morph = null;
function measure() {
  W = $('stage').clientWidth; H = $('stage').clientHeight; scene.size(W, H);
  for (const s of document.querySelectorAll('main > section')) spot[s.id] = [s.offsetTop, s.offsetTop + s.offsetHeight - innerHeight];
  chart(); aim();
}
function aim() {
  const { span: b, long: L } = scene.fit ?? { span: 60, long: 60 }, big = W > 760, V = (y, az, el, wide, tall, oy, open, k = 0, ox = 0) => ({ y, az, el, wide, tall, ox, oy, open, k, gap: 1 });
  const at = (id, f) => mix(...spot[id], f), side = [90, 5, L * (big ? 1.3 : 1.08), L * 0.75, big ? -0.22 : -0.1];
  views = [V(0, 148, 9, b * (big ? 1.35 : 0.95), b * 0.7, big ? -0.42 : -0.24, 0), V(spot.hero[1], 128, 13, b * (big ? 1.4 : 1), b * 0.7, big ? -0.4 : -0.2, 0),
    V(at('tanks', 0.12), ...side, 0), V(at('tanks', 0.34), ...side, 1), V(at('tanks', 0.6), 60, 16, L * (big ? 1.4 : 1), L * 0.8, big ? -0.3 : -0.12, 1), V(at('tanks', 1), 40, 24, L * (big ? 1.4 : 1), L * 0.8, big ? -0.3 : -0.12, 1),
    V(at('side', 0.18), 2, 88, b * (big ? 2.3 : 2.2), L * (big ? 1.75 : 1.5), 0.04, 0.6, 1), V(at('side', 1), 2, 86, b * (big ? 2.3 : 2.2), L * (big ? 1.75 : 1.5), 0.04, 1, 1),
    V(at('yours', 0.12), 0, 50, b * (big ? 2.9 : 2.3), L * 2.5, big ? 0.27 : 0.34, 1, 1), V(at('yours', 1), 0, 44, b * (big ? 2.9 : 2.3), L * 2.5, big ? 0.27 : 0.34, 1, 1),
    V(at('far', 0.12), 158, 14, b * (big ? 3.6 : 2.6), L * 2, big ? 0.68 : 0.7, 0, 1), V(at('far', 1), 146, 14, b * (big ? 3.6 : 2.6), L * 2, big ? 0.68 : 0.7, 0, 1)];
}
function viewAt(y) {
  if (y <= views[0].y) return { ...views[0] };
  for (let i = 1; i < views.length; i++) if (y <= views[i].y) { const a = views[i - 1], b = views[i], t = ease((y - a.y) / Math.max(1, b.y - a.y)), v = {}; for (const k in a) v[k] = mix(a[k], b[k], t); return v; }
  return { ...views.at(-1) };
}
const cv = $('canvas');
cv.onpointerdown = e => { hand.on = true; hand.x = e.clientX; hand.y = e.clientY; cv.setPointerCapture(e.pointerId); };
cv.onpointermove = e => { if (!hand.on) return; hand.v = (e.clientX - hand.x) * 0.3; hand.az += hand.v; hand.el = clamp(hand.el + (e.clientY - hand.y) * 0.2, -40, 60); hand.x = e.clientX; hand.y = e.clientY; };
cv.onpointerup = cv.onpointercancel = () => { hand.on = false; };

// one design turning into the next
const between = (a, b, t) => { if (!a || !b || t >= 1) return b; const o = { ...b }; for (const k in b) if (typeof b[k] === 'number' && k !== 'engines') o[k] = mix(a[k], b[k], t); return o; };
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - before) / 1000); before = now;
  pos = calm ? scrollY : pos + (scrollY - pos) * (1 - Math.exp(-dt * 8)); if (Math.abs(scrollY - pos) < 0.3) pos = scrollY;
  if (!hand.on) { hand.az += hand.v; hand.v *= Math.exp(-dt * 4); hand.az *= Math.exp(-dt * 0.25); hand.el *= Math.exp(-dt * 0.4); }
  const f = (pos - spot.tanks[0]) / (spot.tanks[1] - spot.tanks[0]);
  caps[0].style.opacity = clamp(Math.min((f - 0.02) / 0.08, (0.5 - f) / 0.07)); caps[1].style.opacity = clamp(Math.min((f - 0.52) / 0.07, 1 - (pos - spot.tanks[1]) / (0.4 * H)));
  if (!scene.renderer) return;
  if (morph) { morph.t = calm ? 1 : Math.min(1, morph.t + dt / 0.5); const t = ease(morph.t); shown = { LH2: between(morph.from?.LH2, morph.to.LH2, t), JetA: between(morph.from?.JetA, morph.to.JetA, t) }; scene.set(shown); aim(); if (morph.t >= 1) morph = null; }
  if (pos > spot.more[0] + 4) return;                                                      // the white section covers the picture
  const v = viewAt(pos); v.az += hand.az; v.el = clamp(v.el + hand.el, -30, 89);
  scene.show(v, now, calm);
}
example(EXAMPLES['400 seats, 5,500 nmi']);
measure(); addEventListener('resize', measure); document.fonts?.ready.then(measure);
requestAnimationFrame(frame);
window.__app = { at: spot };
