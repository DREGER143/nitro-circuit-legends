// Cost of the track query per call: hinted (a car's own last index, as in play) and unhinted (grid search).
//   node --import tsx trackgen/bench-query.ts
import { generateTrack } from './index';
import { decodeTrack } from '../src/world/decode';
import { createTrackQuery, emptyPoint } from '../src/world/query';

for (const carClass of ['kart', 'scifi'] as const) {
  const track = decodeTrack(generateTrack({ seed: 7, index: 0, environment: 'circuit', length: 'long', layout: 'technical', carClass }));
  const q = createTrackQuery(track);
  const p = emptyPoint();
  // Points a car passes at 120 steps a second at 30 m/s, wandering across the road.
  const N = 400000, xs = new Float64Array(N), zs = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const d = (k * 30 / 120) % track.lap, o = Math.sin(k * 0.01) * track.halfWidth[0] * 0.9;
    const f = q.pointAt(d, o); xs[k] = f.x; zs[k] = f.z;
  }
  let hint = 0, sum = 0;
  for (let k = 0; k < 2000; k++) { q.locate(xs[k], zs[k], hint, p); hint = p.index; }
  let t0 = performance.now();
  for (let k = 0; k < N; k++) { q.locate(xs[k], zs[k], hint, p); hint = p.index; sum += p.offset; }
  const hinted = (performance.now() - t0) * 1e6 / N;
  t0 = performance.now();
  for (let k = 0; k < N; k += 4) { q.locate(xs[k], zs[k], undefined, p); sum += p.offset; }
  const search = (performance.now() - t0) * 1e6 / (N / 4);
  console.log(`${carClass} long: ${track.count} samples, hinted ${hinted.toFixed(0)} ns/call, unhinted ${search.toFixed(0)} ns/call (${sum > 0 ? '' : ''}load ${(await import('node:os')).loadavg()[0].toFixed(1)})`);
}
