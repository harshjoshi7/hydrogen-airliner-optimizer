// JavaScript copy of h2air/model.py, cases.py and optimise.py. tests/test_js_port.py checks they agree.
// Units: pound, foot, nautical mile, hour. Sources and explanations are in the Python files.
const { cos, exp, log10, PI, sqrt, tan, abs, min, max } = Math;
const SWEEP = 30 * PI / 180, TAPER = 0.30, TC = 0.10, ULTIMATE = 3.75;
const SFC = { JetA: 0.582, LH2: 0.199 };
const SMALL_ENGINE_SEATS = 200, SMALL_ENGINE_SFC = 1.06;
export const LHV = { JetA: 42.76, LH2: 119.9 };
const WING_FUEL_DENSITY = 50.1, LH2_DENSITY = 4.18, FOAM_DENSITY = 2.2, FOAM_CONDUCTIVITY = 0.020;
const LATENT_HEAT = 446e3, UNUSABLE = 0.01, FAIRING = 1.0, OSWALD = 0.75, LANDING_WS = 102.0;
const K_DRAG = 1.117, K_WING = 0.760, K_TAIL = 0.995, K_BODY = 0.735, K_GEAR = 0.001846, GEAR_POWER = 1.273;
const WING_FUEL_RELIEF = 0.5, K_PROPULSION = 0.304, K_PLUMBING = 3.32, K_CONTROLS = 2.76, K_FUEL_TANKS = 0.0061;
const SYSTEMS_FIXED = 855.0, SYSTEMS_SEAT = 157.4, TAIL_H = 1.352, TAIL_V = 0.125, CRUISE_THRUST = 0.697;
const FIELD = { 2: 23.7, 4: 17.2 }, FUEL_VOLUME = 0.505, TANK_SHELL = 0.875, TANK_COVER = 0.55;

export function atmosphere(hFt) {
  const h = hFt * 0.3048;
  let T, p;
  if (h < 11000) { T = 288.15 - 0.0065 * h; p = 101325 * (T / 288.15) ** 5.25588; }
  else { T = 216.65; p = 22632.06 * exp(-(h - 11000) / 6341.62); }
  return [T, p, p / (287.053 * T), sqrt(1.4 * 287.053 * T)];
}

const cabinLength = (pax, width, abreast, decks) => (decks === 1 ? 3.7 * width : 2.5 * width + 40) + 3.0 * pax / abreast;

function tank(fuel, D, foam) {
  const inside = D - 2 * (foam + 0.25), volume = fuel / LH2_DENSITY;
  return [volume, volume / (PI / 4 * inside ** 2) + 2 * (inside / 6 + 2.0), 4 * volume / inside + 2 * 2 * 0.36 * inside ** 2];
}

const friction = (L, rho, V, mu, M) => 0.455 / (log10(rho * V * L * 0.3048 / mu) ** 2.58 * (1 + 0.144 * M * M) ** 0.65);

export function drag(a, W, h, M) {
  const [T, p, rho, c] = atmosphere(h);
  const V = M * c, mu = 1.458e-6 * T ** 1.5 / (T + 110.4), S = a.S;
  const q = 0.7 * p * M * M / 47.880, fine = a.length / a.D;
  const wingForm = (1 + 1.5 * TC + 100 * TC ** 4) * 1.34 * M ** 0.18 * cos(SWEEP) ** 0.28;
  const bodyForm = 1 + 60 / fine ** 3 + fine / 400;
  const cd0 = (friction(a.mac, rho, V, mu, M) * wingForm * a.wet_wing
    + friction(a.length, rho, V, mu, M) * bodyForm * a.wet_body
    + friction(0.6 * a.mac, rho, V, mu, M) * wingForm * a.wet_tail
    + friction(a.pod_length, rho, V, mu, M) * 1.25 * a.wet_pods) / S;
  const CL = W / (q * S), k = cos(SWEEP);
  const crit = 0.95 / k - TC / k ** 2 - CL / (10 * k ** 3) - 0.1077;
  const wave = M > crit ? 20 * (M - crit) ** 4 : 0;
  return CL / (K_DRAG * cd0 + CL * CL / (PI * a.AR * OSWALD) + wave);
}

function wingWeight(W, S, AR, engines, relief) {
  const b = sqrt(AR * S), t = tan(SWEEP) - 2 * (1 - TAPER) / (AR * (1 + TAPER)), s = t / sqrt(1 + t * t);
  const sweep = (1 - s * s) * (1 + 0.03 * max(AR - 5, 0) * s);
  const bend = 0.215 * (0.37 + 0.7 * TAPER) * (b * b / S) / (sweep * TC);
  const w1 = 8.80 * bend * (1 + sqrt(6.25 / b)) * ULTIMATE * b * 1e-6;
  const w2 = 0.68 * (0.333 * S) ** 0.34 * W ** 0.60, w3 = 0.035 * S ** 1.5;
  return K_WING * ((W * (1 - relief) * (1 - 0.03 * engines) * w1 + w2 + w3) / (1 + w1));
}

const boilOff = (area, foam, hours, k) => k * area * 0.092903 * (250 - 20.3) / (foam * 0.3048) * hours * 3600 / LATENT_HEAT * 2.20462;
const sfcFactor = M => 0.6 + 0.47 * M;

function climb(a, W, h, M, sfc, thrust) {
  let fuel = 0, dist = 0, time = 0;
  const n = 8;
  const speed = z => {
    const [, , rho, c] = atmosphere(z);
    return min((z <= 10000 ? 270 : 330) * 0.514444 * sqrt(1.225 / rho), M * c);
  };
  for (let i = 0; i < n; i++) {
    const z0 = 1500 + (h - 1500) * i / n, z1 = 1500 + (h - 1500) * (i + 1) / n, z = 0.5 * (z0 + z1);
    const [, , rho, c] = atmosphere(z), V = speed(z);
    const de = (z1 - z0) + (speed(z1) ** 2 - speed(z0) ** 2) / (2 * 9.80665) / 0.3048;
    const F = CRUISE_THRUST * rho / 1.225 * thrust;
    const excess = max(F / W - 1 / drag(a, W, z, V / c), 0.004);
    const dt = de * 0.3048 / (excess * V) / 3600, burn = sfc * sfcFactor(V / c) * F * dt;
    fuel += burn; dist += V * dt * 3600 / 1852; time += dt; W -= burn;
  }
  return [fuel, dist, time];
}

const hold = (a, W, sfc) => 0.74 * sfc * W / (1.14 * drag(a, W, 30000, 0.65));

function leg(a, W, m, h, sfc, thrust, taxi) {
  const c = atmosphere(h)[3] * 3600 / 1852;
  const f0 = sfc * thrust * taxi * (0.75 * 0.05 * 14 / 60 + 0.48 / 60);
  const [fc, dc, tc] = climb(a, W - f0, h, m.M, sfc, thrust);
  const W1 = W - f0 - fc, ld = drag(a, 0.97 * W1, h, m.M), V = m.M * c;
  sfc *= sfcFactor(m.M);
  const down = 100.0, d = max(m.range - dc - down, 0);
  const f2 = W1 * (1 - exp(-d * sfc / (V * ld))), W2 = W1 - f2;
  const f3 = 0.5 * down * sfc / (V * ld) * W2, f4 = 0.1 * hold(a, W2 - f3, sfc);
  return [f0 + fc + f2 + f3 + f4, tc + d / V + 0.55,
    { taxi: f0, climb: fc, cruise: f2, descent: f3 + f4, climb_distance: dc, cruise_distance: d, LD: ld }];
}

function reserves(a, W, m, h, sfc, thrust) {
  const [minutes, divert, circle] = m.reserve;
  const f1 = W * (1 - exp(-sfc * sfcFactor(m.M) * minutes / 60 / drag(a, W, h, m.M)));
  W -= f1;
  const [fc, dc] = climb(a, W, 30000, 0.65, sfc, thrust);
  const ld = drag(a, W, 30000, 0.65), V = 0.65 * atmosphere(30000)[3] * 3600 / 1852;
  const f2 = fc + W * 0.92 * sfc / (V * ld) * (max(divert - dc - 90, 0) + 45);
  return f1 + f2 + hold(a, W - f2, sfc) * circle / 60;
}

export function size(m, AR, h, margin = 1.0, foam = 0.5) {
  const lh2 = m.fuel === 'LH2', n = m.engines, D = m.width, M = m.M, sig = atmosphere(h)[2] / 1.225;
  let W = m.payload * 4.5;
  const sfc = SFC[m.fuel] * (m.pax <= SMALL_ENGINE_SEATS ? SMALL_ENGINE_SFC : 1.0);
  let fuel = 0.2 * W, thrust = 0.28 * W, S = W / 115, boil = 0, ldw = 0.8 * W, hours = m.range / 480;
  for (let it = 0; it < 200; it++) {
    const L = cabinLength(m.pax, D, m.abreast, m.decks);
    const [vol, Lt, area] = lh2 ? tank(fuel, D, foam) : [0, 0, 0];
    const a = { AR, D, length: L + Lt };
    let need = ldw / LANDING_WS;
    if (!lh2) need = max(need, (fuel / WING_FUEL_DENSITY * sqrt(AR) / (FUEL_VOLUME * TC)) ** (2 / 3));
    a.S = S = margin * need;
    const b = sqrt(AR * S), root = 2 * S / (b * (1 + TAPER));
    a.mac = 2 / 3 * root * (1 + TAPER + TAPER ** 2) / (1 + TAPER);
    a.wet_wing = 2.04 * (S - D * root * (1 - 0.35 * D / b));
    a.wet_body = PI * D * (a.length - 1.3 * D);
    const sh = TAIL_H * S * a.mac / a.length, sv = TAIL_V * S * b / a.length;
    a.wet_tail = 2.04 * (0.77 * sh + sv);
    a.wet_pods = 0.0165 * thrust; a.pod_length = 0.213 * (thrust / n) ** 0.45;
    const ld0 = drag(a, 0.975 * W, h, M);
    const tCruise = 0.975 * W / ld0 / (CRUISE_THRUST * sig), tField = W * (W / S) * FIELD[n] / m.field;
    const tOut = W * (0.05 + (n === 2 ? 0.024 : 0.030)) / (0.52 * (n - 1) / n), tNew = max(tCruise, tField, tOut);
    let burn = 0, w = W, first = 0;
    const seg = [];
    hours = 0;
    for (let k = 0; k < m.legs; k++) {
      const [f, t, s] = leg(a, w, m, h, sfc, tNew, k === 0 ? m.legs : 0);
      if (k === 0) first = w - f;
      burn += f; w -= f; hours += t; seg.push(s);
    }
    const total = burn + reserves(a, w, m, h, sfc, tNew);
    const relief = lh2 ? 0 : WING_FUEL_RELIEF * fuel / W;
    const g = {
      wing: wingWeight(W, S, AR, n, relief),
      tail: K_TAIL * (0.53 * sh * W ** 0.2 * 0.8 + 0.32 * W ** 0.3 * 0.8 * sv ** 0.85),
      body: K_BODY * 1.35 * (L * D) ** 1.28 * (m.decks === 2 ? 1.06 : 1.0) + FAIRING * PI * D * Lt,
      gear: K_GEAR * ldw ** GEAR_POWER,
      propulsion: K_PROPULSION * tNew,
      controls: K_CONTROLS * S,
      systems: SYSTEMS_FIXED + SYSTEMS_SEAT * m.pax,
    };
    if (lh2) {
      boil = boilOff(area, foam, hours, FOAM_CONDUCTIVITY * (m.foam_factor ?? 1));
      g.tanks = TANK_SHELL * (m.tank_factor ?? 1) * vol;
      g.insulation = area * (FOAM_DENSITY * foam + TANK_COVER);
      g.plumbing = 1.8 * K_PLUMBING * (LHV.LH2 / LHV.JetA * fuel) ** 0.48;
      g.unusable = boil + UNUSABLE * fuel;
    } else {
      g.tanks = K_FUEL_TANKS * fuel; g.insulation = 0;
      g.plumbing = K_PLUMBING * fuel ** 0.48;
      g.unusable = 0.025 * fuel;
    }
    const owe = Object.values(g).reduce((x, y) => x + y, 0), Wnew = owe + m.payload + total;
    if (!(Wnew < 5e6)) return null;
    const done = abs(Wnew - W) < 1e-9 * W && abs(tNew - thrust) < 1e-9 * thrust && abs(total - fuel) < 1e-9 * total;
    W = Wnew; fuel = total; thrust = tNew;
    ldw = m.legs > 1 ? first : W - burn;
    if (done) {
      return {
        gross: W, owe, mission_fuel: fuel, block_fuel: burn, payload: m.payload, S, AR, span: b, length: a.length,
        cabin_length: L, tank_length: Lt, tank_volume: vol, tank_area: area, D, thrust: thrust / n, engines: n, LD: ld0,
        sfc, h, foam_ft: foam, boil_off: boil, hours, field: W / S * W / thrust * FIELD[n], groups: g, segments: seg,
        fuel: m.fuel, sh, sv, limits: { thrust: tNew === tCruise ? 'cruise' : tNew === tField ? 'field' : 'engine out' },
        energy: (burn + boil) * 0.45359237 * LHV[m.fuel] * 1000 / (m.pax * m.range * m.legs * 1.852),
      };
    }
  }
  return null;
}

// ---- cases.py ----
export function reserveRule(range, legs = 1) {
  if (legs > 1) return [0.1 * legs * range / 480 * 60, 400, 60];
  return range <= 3500 ? [60, 200, 6] : [0.1 * range / 480 * 60, 200, 30];
}

export function newMission(fuel, pax, range, M = 0.85, field = 8000, tank_factor = 1, foam_factor = 1) {
  const body = pax <= 160 ? { width: 13.33, abreast: 6, decks: 1, engines: 2 }
    : pax <= 260 ? { width: 20.08, abreast: 8, decks: 1, engines: 4 }
      : fuel === 'LH2' ? { width: 23.63, abreast: 16, decks: 2, engines: 4 }
        : { width: 21.46, abreast: 12, decks: 2, engines: 4 };
  return { ...body, fuel, pax, payload: 220 * pax, range, legs: 1, M, field, reserve: reserveRule(range), tank_factor, foam_factor };
}

// ---- optimise.py ----
export const LOW = [7.0, 28.0, 1.0, 0.15], HIGH = [11.0, 42.0, 1.6, 1.0];
const START = [[10.0, 35.0, 1.05, 0.5], [8.0, 38.0, 1.3, 0.35]], FAIL = 1e9;

function simplex(f, x0, step, tol = 1e-10, maxIter = 400) {
  const n = x0.length, order = () => pts.sort((p, q) => p[0] - q[0]);
  let pts = [x0.slice(), ...step.map((s, i) => x0.map((v, j) => v + (i === j ? s : 0)))].map(p => [f(p), p]);
  for (let it = 0; it < maxIter; it++) {
    order();
    if (pts[n][0] - pts[0][0] <= tol * abs(pts[0][0])) break;
    const mid = x0.map((_, j) => pts.slice(0, n).reduce((s, p) => s + p[1][j], 0) / n);
    const at = c => { const x = mid.map((v, j) => v + c * (pts[n][1][j] - v)); return [f(x), x]; };
    const r = at(-1);
    if (r[0] < pts[0][0]) { const e = at(-2); pts[n] = e[0] < r[0] ? e : r; }
    else if (r[0] < pts[n - 1][0]) pts[n] = r;
    else {
      const c = r[0] < pts[n][0] ? at(-0.5) : at(0.5);
      if (c[0] < min(r[0], pts[n][0])) pts[n] = c;
      else pts = pts.map((p, i) => { if (!i) return p; const x = p[1].map((v, j) => 0.5 * (v + pts[0][1][j])); return [f(x), x]; });
    }
  }
  order();
  return [pts[0][1], pts[0][0]];
}

export function optimise(m, goal = 'energy') {
  const n = m.fuel === 'LH2' ? 4 : 3;
  const clamp = x => x.map((v, i) => min(max(v, LOW[i]), HIGH[i]));
  const build = x => { const c = clamp(x); return size(m, c[0], 1000 * c[1], c[2], n === 4 ? c[3] : 0.5); };
  const score = x => {
    const r = build(x), c = clamp(x), outside = x.reduce((s, v, i) => s + abs(v - c[i]), 0);
    return (r ? r[goal] : FAIL) * (1 + outside);
  };
  let best = null;
  for (const start of START) {
    let [x, v] = simplex(score, start.slice(0, n), [1.0, 2.0, 0.1, 0.1].slice(0, n));
    [x, v] = simplex(score, clamp(x), [-0.5, -1.0, 0.05, 0.05].slice(0, n));
    if (!best || v < best[1]) best = [x, v];
  }
  return best[1] < FAIL ? build(best[0]) : null;
}
