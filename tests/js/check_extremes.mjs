// Every corner of the page's sliders must give either a sensible aircraft or a clear refusal (null).
import { newMission, optimise } from '../../web/js/model.js';

const FT = 0.3048;
let run = 0, refused = 0, bad = 0;
for (const pax of [100, 450]) for (const range of [500, 7000]) for (const M of [0.7, 0.88]) for (const field of [1600, 3600])
  for (const [tank, foam] of [[0.5, 0.5], [2.5, 3]]) for (const fuel of ['LH2', 'JetA']) {
    if (fuel === 'JetA' && tank > 1) continue;                      // no effect on kerosene
    for (const goal of ['energy', 'gross']) {
      const a = optimise(newMission(fuel, pax, range, M, field / FT, tank, foam), goal);
      run++;
      if (!a) { refused++; continue; }
      const numbers = Object.values(a).filter(v => typeof v === 'number').concat(Object.values(a.groups));
      const ok = numbers.every(v => Number.isFinite(v) && v >= 0) && a.field <= field / FT * (1 + 1e-6)
        && a.LD > 8 && a.LD < 30 && a.owe < a.gross
        && Math.abs(a.owe + a.payload + a.mission_fuel - a.gross) < 1e-6 * a.gross;
      if (!ok) { bad++; console.log('BAD', { fuel, pax, range, M, field, tank, foam, goal }, a); }
    }
  }
console.log(`${run} extreme cases, ${refused} refused, ${bad} bad`);
process.exit(bad ? 1 : 0);
