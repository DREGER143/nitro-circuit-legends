// Run from the track template with node --import tsx scripts/compare-corner-races.ts.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { CAR_CLASSES, type CarClass } from '../src/seams/ids';
import { fixture, dt } from '../tests/helpers/race-fixture';
import { Race } from '../src/sim/race';
import { trackFromQuery } from '../src/sim/track';
import { decodeTrack } from '../src/world/decode';
import { createTrackQuery } from '../src/world/query';

const data = decodeTrack(JSON.parse(readFileSync(new URL('../assets/tracks/race-1.json', import.meta.url), 'utf8')));
// Physics 3 finish times on 5c06e521, in 120 Hz simulation ticks.
const baseline = {
  kart: [17152, 17275, 17502, 17322, 17188, 18313, 17586, 17844],
  regular: [14604, 16245, 15323, 15924, 14754, 16371, 15635, 16091],
  scifi: [10919, 11954, 11077, 11294, 11193, 11640, 11345, 11684],
};
export function compareCornerRace(cls: CarClass) {
  const setup = fixture(cls, 'foundry', 'normal', 3).setup;
  const race = new Race({ ...setup, seed: 173, track: trackFromQuery(data, createTrackQuery(data)) });
  const controls = new Map();
  while (!race.closed && race.time < 500) {
    race.step(dt, controls);
    race.drain();
  }
  if (!race.closed || race.cars.some(car => car.finishTime === null)) throw Error(cls + ' did not finish');
  const times = race.cars.map(car => car.finishTime!);
  const before = baseline[cls].map(ticks => ticks * dt);
  const changes = times.map((time, seat) => 100 * (time / before[seat] - 1));
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const corrections = race.cars.map(car => car.cornerCorrections);
  return {
    baselineSecondsBySeat: before,
    class: cls,
    order: race.results.map(row => row.seat).join(''),
    secondsBySeat: times.map(t => +t.toFixed(3)),
    changePercentBySeat: changes.map(v => +v.toFixed(3)),
    largestAbsolutePercent: +Math.max(...changes.map(Math.abs)).toFixed(3),
    fieldMeanChangePercent: +(100 * (sum(times) / sum(before) - 1)).toFixed(3),
    correctionsBySeat: corrections,
    maxCorrections: Math.max(...corrections),
    meanCorrections: sum(corrections) / corrections.length,
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  for (const cls of CAR_CLASSES) console.log(JSON.stringify(compareCornerRace(cls)));
}
