import { LHV } from './model.js';
import { AircraftScene } from './scene.js';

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
const CLOSE = 0.06;   // largest error of the hydrogen-to-kerosene energy ratio in validation up to 5,500 nmi

const num = (v, d = 0) => v.toLocaleString('en', { minimumFractionDigits: d, maximumFractionDigits: d });
const ROWS = [
  ['Energy, kJ per seat-km', a => num(a.energy)],
  ['Take-off weight, t', a => num(a.gross * LB / 1000, 1)],
  ['Operating empty weight, t', a => num(a.owe * LB / 1000, 1)],
  ['Trip fuel, t', a => num(a.block_fuel * LB / 1000, 1)],
  ['Reserve fuel, t', a => num((a.mission_fuel - a.block_fuel) * LB / 1000, 1)],
  ['Boiled off in flight, t', a => a.fuel === 'LH2' ? num(a.boil_off * LB / 1000, 2) : '–'],
  ['Tanks and foam, t', a => a.fuel === 'LH2' ? num((a.groups.tanks + a.groups.insulation) * LB / 1000, 1) : '–'],
  ['Foam thickness, mm', a => a.fuel === 'LH2' ? num(a.foam_ft * FT * 1000) : '–'],
  ['Lift-to-drag ratio', a => num(a.LD, 1)],
  ['Wing area, m²', a => num(a.S * FT * FT)],
  ['Wing span, m', a => num(a.span * FT, 1)],
  ['Wing aspect ratio', a => num(a.AR, 1)],
  ['Length, m', a => num(a.length * FT, 1)],
  ['Cruise altitude, m', a => num(a.h * FT)],
  ['Engine thrust, kN', a => `${a.engines} × ${num(a.thrust * 4.4482216 / 1000)}`],
  ['Runway needed, m', a => num(a.field * FT)],
];

const scene = new AircraftScene($('canvas'));
const worker = new Worker('js/worker.js', { type: 'module' });
let id = 0, curve = [], current = null, timer = 0;

const settings = () => ({
  pax: +$('pax').value, range: +$('range').value, M: +$('M').value, field: $('field').value / FT,
  tank: $('tank').value / 100, foam: $('foam').value / 100, goal: document.querySelector('[name=goal]:checked').value,
});

function labels() {
  for (const [k, f] of Object.entries(SLIDERS)) { $(k + '_o').value = f($(k).value); $(k).setAttribute('aria-valuetext', f($(k).value)); }
}

function request() {
  labels();
  $('rows').className = 'busy';
  clearTimeout(timer);
  timer = setTimeout(() => { curve = []; worker.postMessage({ id: ++id, ...settings() }); }, 60);
}

function verdict(h, k) {
  const names = [!h && 'hydrogen', !k && 'kerosene'].filter(Boolean);
  if (names.length) return [`No ${names.join(' or ')} aircraft can fly this mission.`, 'Its weight keeps growing faster than the fuel it can carry. Try a shorter range, lighter tanks or a lower Mach number.'];
  const gap = h.energy / k.energy - 1, pc = num(Math.abs(gap) * 100, 0);
  const w = Math.round(100 * (h.gross / k.gross - 1));
  const weight = `The hydrogen aircraft is ${Math.abs(w)}% ${w < 0 ? 'lighter' : 'heavier'} at take-off and ${num((h.length - k.length) * FT)} m longer.`;
  if (Math.abs(gap) < CLOSE) return ['Too close to call on energy.', `The model gives hydrogen ${pc}% ${gap < 0 ? 'less' : 'more'}, which is within its error. ${weight}`];
  return [`Hydrogen uses ${pc}% ${gap < 0 ? 'less' : 'more'} energy per seat.`, weight];
}

function results({ LH2, JetA }) {
  current = { LH2, JetA };
  const [head, more] = verdict(LH2, JetA);
  $('verdict').replaceChildren(head, Object.assign(document.createElement('small'), { textContent: more }));
  $('rows').className = '';
  $('rows').innerHTML = ROWS.map(([name, f]) => `<tr><th scope="row">${name}</th><td>${LH2 ? f(LH2) : '–'}</td><td>${JetA ? f(JetA) : '–'}</td></tr>`).join('');
  scene.show(current);
}

function chart() {
  const s = settings(), seats = s.pax <= 160 ? 130 : s.pax <= 260 ? 200 : 400;
  const dots = PRINTED.filter(p => p[0] === seats).map(([n, R, f, lb]) => [R, lb * LB * LHV[f] * 1000 / (n * R * 1.852), f]);
  const all = [...curve.flatMap(c => [c.energy.LH2, c.energy.JetA]), ...dots.map(d => d[1]), current?.LH2?.energy, current?.JetA?.energy].filter(Boolean);
  if (!all.length) return;
  const lo = Math.floor(Math.min(...all) / 100) * 100, hi = Math.min(Math.ceil(Math.max(...all) / 100) * 100, lo + 1600);
  const X = r => 40 + 290 * r / 7000, Y = e => 190 - 170 * (e - lo) / (hi - lo), out = [];
  const step = hi - lo > 800 ? 400 : hi - lo > 400 ? 200 : 100;
  for (let e = lo; e <= hi; e += step) out.push(`<path d="M40 ${Y(e)}H330" stroke="#34414a"/><text x="34" y="${Y(e) + 4}" text-anchor="end">${e}</text>`);
  for (let r = 1000; r <= 7000; r += 2000) out.push(`<text x="${X(r)}" y="206" text-anchor="${r === 7000 ? 'end' : 'middle'}">${r.toLocaleString('en')}</text>`);
  out.push('<text x="40" y="12">kJ per seat-km</text><text x="330" y="224" text-anchor="end">Range, nmi</text>');
  out.push(`<path d="M${X(s.range)} 20V190" stroke="#a5b3bb" stroke-dasharray="3 4"/>`);
  for (const [f, colour] of [['LH2', '#35c8e8'], ['JetA', '#f2a541']]) {
    const pts = curve.filter(c => c.energy[f] && c.energy[f] <= hi).map(c => `${X(c.range).toFixed(1)} ${Y(c.energy[f]).toFixed(1)}`);
    if (pts.length > 1) out.push(`<path d="M${pts.join('L')}" fill="none" stroke="${colour}" stroke-width="2.2"/>`);
    for (const d of dots.filter(q => q[2] === f)) out.push(`<circle cx="${X(d[0])}" cy="${Y(d[1])}" r="4.5" fill="none" stroke="${colour}" stroke-width="2"><title>Printed design, ${seats} seats: ${num(d[1])} kJ per seat-km</title></circle>`);
  }
  $('chart').innerHTML = out.join('');
}

worker.onmessage = ({ data: m }) => {
  if (m.id !== id) return;
  if (m.range) curve.push(m); else results(m);
  chart();
};
worker.onerror = () => { $('verdict').textContent = 'The calculation failed to start. Reload the page.'; };

$('preset').innerHTML = [...Object.keys(EXAMPLES), 'Custom'].map(n => `<option>${n}</option>`).join('');
$('preset').onchange = () => {
  const e = EXAMPLES[$('preset').value];
  if (!e) return;
  for (const [k, v] of Object.entries({ ...BASE, ...e })) $(k).value = v;
  request();
};
for (const k of Object.keys(SLIDERS)) $(k).oninput = () => { $('preset').value = 'Custom'; request(); };
document.querySelectorAll('[name=goal]').forEach(r => { r.onchange = request; });
$('home').onclick = () => scene.home();
$('preset').value = '400 seats, 5,500 nmi';
$('preset').onchange();
