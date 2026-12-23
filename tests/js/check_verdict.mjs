// The headline must say which way the model's error leans, and by how much at the chosen range.
import assert from 'node:assert/strict';
import { lean, verdict } from '../../web/js/verdict.js';

const plane = energy => ({ energy, gross: 1000, length: 100 });
const say = (h, k, range) => verdict(plane(h), plane(k), range).join(' ');

assert.equal(lean(1500), 0.06);
assert.equal(lean(5500), 0.06);
assert.ok(Math.abs(lean(7000) - 0.07) < 1e-12);      // between 6% at 5,500 nmi and 9% at 10,000 nmi
assert.ok(Math.abs(lean(10000) - 0.09) < 1e-12);

assert.match(say(92, 100, 5500), /^Hydrogen uses 8% less energy per seat\. .*leans up to 6% toward hydrogen.*as small as 2%/);
assert.match(say(110, 100, 5500), /^Hydrogen uses 10% more energy per seat\. .*leans up to 6% toward hydrogen.*larger/);
assert.match(say(95, 100, 5500), /^Too close to call/);
assert.match(say(93.5, 100, 5500), /^Hydrogen uses/);
assert.match(say(93.5, 100, 7000), /^Too close to call/);   // the error is larger at longer range
assert.match(verdict(null, plane(100), 7000)[0], /No hydrogen aircraft/);
console.log('headline checks passed');
