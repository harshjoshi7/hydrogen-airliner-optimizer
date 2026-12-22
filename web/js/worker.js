// Sizes and optimises aircraft off the main thread.
import { newMission, optimise } from './model.js';

const RANGES = [500, 750, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 7000];
let id = 0;

const solve = (s, fuel, range) => optimise(newMission(fuel, s.pax, range, s.M, s.field, s.tank, s.foam), s.goal);

onmessage = ({ data: s }) => {
  id = s.id;
  postMessage({ id, LH2: solve(s, 'LH2', s.range), JetA: solve(s, 'JetA', s.range) });
  let i = 0;
  const step = () => {                       // one range at a time, so that a new request can interrupt
    if (s.id !== id) return;
    if (i === RANGES.length) return;
    const range = RANGES[i++], point = f => solve(s, f, range)?.energy ?? null;
    postMessage({ id, range, energy: { LH2: point('LH2'), JetA: point('JetA') }, last: i === RANGES.length });
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
};
