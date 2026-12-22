// Reads cases as JSON on standard input, writes the JavaScript results. Used by tests/test_js_port.py.
import { readFileSync } from 'node:fs';
import { size, optimise, newMission } from '../../web/js/model.js';
const cases = JSON.parse(readFileSync(0, 'utf8'));
console.log(JSON.stringify({
  size: cases.size.map(([m, ...x]) => size(m, ...x)),
  optimise: cases.optimise.map(([m, goal]) => optimise(m, goal)),
  mission: cases.mission.map(x => newMission(...x)),
}));
