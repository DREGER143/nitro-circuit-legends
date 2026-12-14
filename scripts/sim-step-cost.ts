// The perf gate's simulation budget: an eight-car race's fixed step, median over 2000 racing steps, at most 400 µs
// on the gate's machine (wall clock, so it lives here and not in the unit tests). Prints one JSON line.
import { loadavg } from 'node:os';
import { neutral } from '../src/sim/car';
import { dt, fixture, median } from '../tests/helpers/race-fixture';

const race = fixture('regular', 'foundry', 'normal', 3);
const inputs = new Map([[0, neutral()]]);
while (race.time < 2) race.step(dt, inputs);
const samples: number[] = [];
for (let i = 0; i < 2000; i++) {
  const start = performance.now();
  race.step(dt, inputs);
  samples.push((performance.now() - start) * 1000);
  race.drain();
}
const us = median(samples);
console.log(JSON.stringify({ simStepMedianUs: Number(us.toFixed(1)), limitUs: 400, load: loadavg()[0], passed: us <= 400 }));
