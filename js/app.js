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

// The sentence: what each phrase says, and which control it opens
const SAY = {
  pax: () => `${$('pax').value} people`, range: () => `${(+$('range').value).toLocaleString('en')} nautical miles`, M: () => `Mach ${(+$('M').value).toFixed(2)}`,
  field: () => `${(+$('field').value).toLocaleString('en')} m`, goal: () => (document.querySelector('[name=goal]:checked').value === 'energy' ? 'energy' : 'take-off weight'),
  tank: () => `${$('tank').value}%`, foam: () => `${$('foam').value}%`,
};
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

const scene = new AircraftScene($('canvas'));
$('no3d').hidden = !!scene.renderer;
const worker = new Worker('js/worker.js', { type: 'module' });
const phrases = [...document.querySelectorAll('[data-for]')];
let id = 0, curve = [], current = null, timer = 0;

const settings = () => ({
  pax: +$('pax').value, range: +$('range').value, M: +$('M').value, field: $('field').value / FT,
  tank: $('tank').value / 100, foam: $('foam').value / 100, goal: document.querySelector('[name=goal]:checked').value,
});

function labels() {
  for (const b of phrases) b.textContent = SAY[b.dataset.for]();
  for (const [k, f] of Object.entries(SLIDERS)) { $(k + '_o').value = f($(k).value); $(k).setAttribute('aria-valuetext', f($(k).value)); }
}

function request() {
  labels();
  $('rows').className = $('main_rows').className = 'busy';
  clearTimeout(timer);
  timer = setTimeout(() => { curve = []; worker.postMessage({ id: ++id, ...settings() }); }, 60);
}

function results({ LH2, JetA }) {
  current = { LH2, JetA };
  const [head, more] = verdict(LH2, JetA, +$('range').value);
  $('verdict').textContent = head.replace(/\.$/, '');
  $('caution').textContent = more;
  $('rows').className = $('main_rows').className = '';
  $('main_rows').innerHTML = MAIN.map(([name, f]) => `<tr><td>${LH2 ? f(LH2) : '–'}</td><th scope="row">${name}</th><td>${JetA ? f(JetA) : '–'}</td></tr>`).join('');
  $('rows').innerHTML = ROWS.map(([name, f]) => `<tr><th scope="row">${name}</th><td>${LH2 ? f(LH2) : '–'}</td><td>${JetA ? f(JetA) : '–'}</td></tr>`).join('');
  scene.show(current);
}

function chart() {
  const s = settings(), seats = s.pax <= 160 ? 130 : s.pax <= 260 ? 200 : 400;
  const dots = PRINTED.filter(p => p[0] === seats).map(([n, R, f, lb]) => [R, lb * LB * LHV[f] * 1000 / (n * R * 1.852), f]);
  const all = [...curve.flatMap(c => [c.energy.LH2, c.energy.JetA]), ...dots.map(d => d[1]), current?.LH2?.energy, current?.JetA?.energy].filter(Boolean);
  if (!all.length) return;
  const lo = Math.floor((Math.min(...all) - 25) / 100) * 100, hi = Math.min(Math.ceil(Math.max(...all) / 100) * 100, lo + 1600);
  const near = curve.find(c => c.range === 2500)?.energy, higher = near && near.LH2 > near.JetA ? 'LH2' : 'JetA';
  const svg = $('chart'), W = svg.clientWidth || 640, H = svg.clientHeight || 390, L = 50, R = W - 16, B = H - 48, T = 34;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const X = r => L + (R - L) * r / 7000, Y = e => B - (B - T) * (e - lo) / (hi - lo), out = [];
  const step = hi - lo > 800 ? 400 : hi - lo > 400 ? 200 : 100;
  for (let e = lo; e <= hi; e += step) out.push(`<path d="M${L} ${Y(e)}H${R}" stroke="${e === lo ? '#14171c' : '#d5dade'}"/><text x="${L - 8}" y="${Y(e) + 5}" text-anchor="end">${num(e)}</text>`);
  for (let r = W < 480 ? 2000 : 1000; r <= 7000; r += W < 480 ? 2000 : 1000) out.push(`<text x="${X(r)}" y="${B + 21}" text-anchor="${r === 7000 ? 'end' : 'middle'}">${r.toLocaleString('en')}</text>`);
  out.push(`<text x="0" y="14">kJ per seat, per km</text><text x="${R}" y="${H - 5}" text-anchor="end">Range, nautical miles</text>`);
  out.push(`<path d="M${X(s.range)} ${T}V${B}" stroke="#14171c" stroke-dasharray="3 5"/><text x="${X(s.range) + (s.range > 5200 ? -8 : 8)}" y="${T + 6}" text-anchor="${s.range > 5200 ? 'end' : 'start'}">your range</text>`);
  for (const [f, colour, dark, name] of [['LH2', '#1b86c6', '#0f5c8c', 'Hydrogen'], ['JetA', '#e87400', '#9a4600', 'Kerosene']]) {
    const pts = curve.filter(c => c.energy[f] && c.energy[f] <= hi).map(c => [X(c.range), Y(c.energy[f])]);
    if (pts.length > 1) out.push(`<path d="M${pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="${colour}" stroke-width="4" stroke-linejoin="round"/>`);
    const at = pts.length > 5 ? pts.reduce((a, b) => (Math.abs(b[0] - X(2700)) < Math.abs(a[0] - X(2700)) ? b : a)) : null, above = f === higher;
    if (at) out.push(`<text x="${at[0]}" y="${at[1] + (above ? -14 : 26)}" text-anchor="middle" style="fill:${dark};font-weight:800;font-size:18px">${name}</text>`);
    for (const d of dots.filter(q => q[2] === f)) out.push(`<circle cx="${X(d[0])}" cy="${Y(d[1])}" r="6.5" fill="#fff" stroke="${colour}" stroke-width="3"><title>Printed design, ${seats} seats: ${num(d[1])} kJ per seat-km</title></circle>`);
  }
  svg.innerHTML = out.join('');
}

worker.onmessage = ({ data: m }) => {
  if (m.id !== id) return;
  if (m.range) curve.push(m); else results(m);
  chart();
};
worker.onerror = () => { $('verdict').textContent = 'The calculation failed to start. Reload the page.'; };

// Each phrase opens its control in the tray below the sentence
function open(b) {
  for (const q of phrases) { q.setAttribute('aria-expanded', q === b); q.setAttribute('aria-controls', `d_${q.dataset.for}`); $(`d_${q.dataset.for}`).classList.toggle('on', q === b); }
}
for (const b of phrases) b.onclick = () => { open(b); $(`d_${b.dataset.for}`).querySelector('input:checked, input[type=range]').focus({ preventScroll: true }); };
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
$('home').onclick = () => scene.home();
new ResizeObserver(() => requestAnimationFrame(chart)).observe($('chart').parentElement);
open(phrases[0]);
example(EXAMPLES['400 seats, 5,500 nmi']);
