// The variety and validity survey: seeds 0..49 for every environment, length, layout and class. Prints one line per
// group (valid, distinct fingerprints, draws, generation time, lap time) and fails if a group is below the bar
// (all 50 valid, at least 45 distinct fingerprints).
//   node --import tsx trackgen/survey.ts [--seeds 50] [--env circuit,canyon] [--class kart] [--elevation wild] [--length medium,long]
//        [--layout mixed,flowing] [--cups 20]
import { CAR_CLASSES, CLASS_ELEVATION, ENVIRONMENTS, TRACK_LAYOUTS, TRACK_LENGTHS } from '../src/seams/ids';
import { openingTime } from './opening';
import { generateTrackDetailed } from './index';
import { validateTrack } from './validate';
import { CLASS_SHAPES } from './classes';
import { lineClock, longestBoxGap } from './furniture';
import { clearSponsors } from '../src/world/sponsors';

const args = process.argv.slice(2);
const opt = (name: string, fallback: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const seeds = Number(opt('seeds', '50'));
const envs = opt('env', ENVIRONMENTS.join(',')).split(',').filter(e => e !== 'none') as (typeof ENVIRONMENTS)[number][];
const classes = opt('class', CAR_CLASSES.join(',')).split(',') as (typeof CAR_CLASSES)[number][];
const layouts = opt('layout', TRACK_LAYOUTS.join(',')).split(',') as (typeof TRACK_LAYOUTS)[number][];
const elevations = opt('elevation', 'auto').split(',') as ('auto' | 'gentle' | 'rolling' | 'wild')[];
const lengths = opt('length', TRACK_LENGTHS.join(',')).split(',') as (typeof TRACK_LENGTHS)[number][];
// The bridge claim: of wild medium or long, mixed or flowing laps, at least 30 % cross over themselves, per class and place.
const crossings = new Map<string, { laps: number; crossing: number }>();
let failed = 0;
for (const elevation of elevations) for (const environment of envs) for (const carClass of classes) for (const length of lengths) for (const layout of layouts) {
  const prints = new Set<string>();
  let valid = 0, draws = 0, ms = 0, worstMs = 0, lapTime = 0, bytes = 0, worstOpen = 0, fewestJumps = Infinity, fewestBoards = Infinity, worstBoxGap = 0, crossed = 0;
  const problems: string[] = [];
  for (let seed = 0; seed < seeds; seed++) {
    const t0 = performance.now();
    try {
      const { track, stats } = generateTrackDetailed({ seed, index: 0, environment, length, layout, carClass, elevation });
      const dt = performance.now() - t0;
      ms += dt; worstMs = Math.max(worstMs, dt); draws += stats.draws; lapTime += stats.lapTime;
      bytes += JSON.stringify(track).length;
      worstOpen = Math.max(worstOpen, openingTime({ lap: track.lap, step: track.step, speed: track.line.speed, grid: track.grid, corners: track.corners }, track.carClass).seconds);
      fewestJumps = Math.min(fewestJumps, track.ramps.length);
      if (track.crossings.length) crossed++;
      const centre = { x: track.centre.x, z: track.centre.z, count: track.centre.x.length, step: track.step };
      worstBoxGap = Math.max(worstBoxGap, longestBoxGap(track.boxes.map(b => b.distance), lineClock(track.line.speed, track.step, track.lap)));
      fewestBoards = Math.min(fewestBoards, clearSponsors(centre, track.scenery, CLASS_SHAPES[carClass].scale).length);
      const issues = validateTrack(track);
      if (issues.length) problems.push(`seed ${seed}: ${issues[0]}`);
      else valid++;
      prints.add(track.fingerprint);
    } catch (error) {
      problems.push(`seed ${seed}: ${(error as Error).message}`);
    }
  }
  if ((elevation === 'auto' ? CLASS_ELEVATION[carClass] : elevation) === 'wild' && length !== 'short' && layout !== 'technical') {
    const key = `${carClass} ${environment}`, c = crossings.get(key) ?? { laps: 0, crossing: 0 };
    c.laps += seeds; c.crossing += crossed; crossings.set(key, c);
  }
  const ok = valid === seeds && prints.size >= Math.ceil(seeds * 0.9);
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${elevation} ${environment} ${carClass} ${length} ${layout}: valid ${valid}/${seeds}, distinct ${prints.size}, draws ${(draws / seeds).toFixed(1)}, ${(ms / seeds).toFixed(1)} ms (worst ${worstMs.toFixed(0)}), lap ${(lapTime / seeds).toFixed(1)} s, first exit ≤ ${worstOpen.toFixed(2)} s after GO, jumps ≥ ${fewestJumps}, clear sponsor boards ≥ ${fewestBoards}, box rows ≤ ${worstBoxGap.toFixed(1)} s apart, crossings ${crossed}/${seeds}, ${(bytes / seeds / 1024).toFixed(0)} KB${problems.length ? ` | ${problems.slice(0, 2).join(' | ')}` : ''}`);
}
// `--cups n`: default-settings cups (kart circuit medium mixed, auto elevation, three races) for seeds 1..n; most must
// cross over themselves at least once.
const cups = Number(opt('cups', '0'));
if (cups > 0) {
  let bridged = 0;
  for (let seed = 1; seed <= cups; seed++) {
    let k = 0;
    for (let index = 0; index < 3; index++) if (generateTrackDetailed({ seed, index, environment: 'circuit', length: 'medium', layout: 'mixed', carClass: 'kart', elevation: 'auto' }).track.crossings.length) k++;
    if (k) bridged++;
  }
  const ok = bridged > cups / 2;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} default cups with a bridge: ${bridged}/${cups} (more than half)`);
}
for (const [key, c] of crossings) {
  const share = c.crossing / c.laps, ok = share >= 0.3;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} crossings, wild medium/long mixed/flowing ${key}: ${c.crossing}/${c.laps} (${Math.round(100 * share)} %, at least 30 %)`);
}
if (failed) { console.log(`${failed} group(s) below the bar`); process.exitCode = 1; }
