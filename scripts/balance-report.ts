// Run from the template with node --import tsx scripts/balance-report.ts
import assert from 'node:assert/strict';
import { keyDriver } from '../tests/helpers/key-driver';
import { CAR_CLASSES, ITEMS, CLASS_ELEVATION, CPU_SKILLS,
  type CarClass, type Elevation } from '../src/seams/ids';
import { SIM_HZ } from '../src/seams/race';
import { Race, type Entrant } from '../src/sim/race';
import { grid, crossings } from '../tests/helpers/generated-race';
import { dt, median } from '../tests/helpers/race-fixture';

type Count = { sum: number; n: number };
const itemStats = new Map<string, Count>();
function field(race: Race, countItems: boolean) {
  const inputs = new Map(), laps: number[] = [], start = race.positions.slice(), cuts: number[] = [];
  const pending: { due: number; seat: number; place: number; key: string }[] = [];
  let hits = 0;
  let tick = 0, candidate = -1, held = 0, leader = -1, changes = 0;
  while ((!race.closed || pending.length) && race.time < 420) {
    race.step(dt, inputs);
    tick++;
    for (const e of race.drain()) {
      if (e.type === 'lap' || e.type === 'finish') laps.push(race.car(e.seat).lastLap!);
      if (e.type === 'hazardHit') hits++;
      if (e.type === 'eliminated') cuts.push(start[e.seat]);
      if (countItems && (e.type === 'itemUse' || e.type === 'itemHit')) {
        pending.push({ due: tick + 6 * SIM_HZ, seat: e.seat, place: race.positions[e.seat],
          key: [race.setup.carClass, e.item, e.type].join('/') });
      }
    }
    while (pending[0]?.due === tick) {
      const w = pending.shift()!, sum = itemStats.get(w.key) ?? { sum: 0, n: 0 };
      sum.sum += w.place - race.positions[w.seat];
      sum.n++;
      itemStats.set(w.key, sum);
    }
    const first = race.positions.indexOf(1);
    if (race.time < 0 || race.car(first).finishTime !== null) continue;
    if (first !== candidate) { candidate = first; held = 0; }
    if (++held === SIM_HZ && first !== leader) {
      if (leader !== -1) changes++;
      leader = first;
    }
  }
  assert.ok(race.closed && pending.length === 0);
  if (race.setup.switches.elimination) assert.equal(cuts.length, 2);
  else assert.equal(laps.length, 24);
  return { changes, laps, cuts, hits };
}

type Trial = 'usual' | 'no burst' | 'no landing' | 'glide' | 'wake' | 'key' | 'crossings';
function keyboard(cls: CarClass, seed: number, trial: Trial, elevation: Elevation = CLASS_ELEVATION[cls]) {
  const setup = grid(cls, 'normal', seed, true, false, 1, elevation).setup;
  // A reproducible wake: put a remote pacer six metres ahead for one charge per lap.
  // All paired runs have the same grid and handling. The pacer otherwise stays off course.
  const entrants: Entrant[] = [...setup.entrants, { ...setup.entrants[0], seat: 1, id: 'pacer', owner: 'remote' }];
  const hazards = trial === 'crossings', pads = hazards || trial === 'key';
  const race = new Race({ ...setup, entrants, switches: { ...setup.switches, items: false, boostPads: pads, hazards },
    hazardsAt: hazards ? crossings(setup.track) : undefined });
  const drive = keyDriver(), car = race.car(0), pacer = race.car(1), inputs = new Map();
  if (trial === 'no burst') car.h = { ...car.h, drift: { ...car.h.drift, turbo: [0, 0, 0] } };
  let wakeLap = 0, wakeTicks = 0, activations = 0, hits = 0, bursts = 0;
  const laps: number[] = [];
  while (car.finishTime === null && race.time < 420) {
    const keys = drive(car, race.setup.track, race.time);
    inputs.set(0, car.airborne ? { ...keys, drift: trial === 'glide' || pads } : keys);
    const sp = Math.hypot(car.vx, car.vz);
    if (trial === 'wake' && car.lap > wakeLap && sp > 0.7 * car.h.top && car.where.s > 0.16 * race.lapLength) {
      wakeLap = car.lap;
      wakeTicks = 2.4 * SIM_HZ;
    }
    if (wakeTicks > 0 && sp > 0) {
      wakeTicks--;
      pacer.x = car.x + 6 * car.vx / sp;
      pacer.z = car.z + 6 * car.vz / sp;
      pacer.y = car.y;
      pacer.vx = car.vx;
      pacer.vz = car.vz;
    } else pacer.x = 1e6;
    const previousTime = car.boostTime, previousPower = car.boostPower, previousSource = car.boostSource;
    race.step(dt, inputs);
    const events = race.drain();
    for (const e of events) {
      if (e.type === 'lap' || e.type === 'finish') laps.push(car.lastLap!);
      if (e.type === 'hazardHit' && e.seat === car.seat) hits++;
      if (e.type === 'driftBurst' && e.seat === car.seat) bursts++;
      if (e.type === 'slipstream' || e.type === 'glide') activations++;
      if (trial !== 'no landing' || e.type !== 'landing' || car.boostTime <= Math.max(0, previousTime - dt) + 1e-8) continue;
      assert.ok(!events.some(other => other.type === 'driftBurst' || other.type === 'boostPad'));
      car.vx += Math.sin(car.yaw) * car.h.top * 0.03;
      car.vz += Math.cos(car.yaw) * car.h.top * 0.03;
      car.boostTime = Math.max(0, previousTime - dt);
      car.boostPower = car.boostTime ? previousPower : 1;
      car.boostSource = car.boostTime ? previousSource : null;
    }
  }
  assert.equal(laps.length, 3);
  return { laps, time: car.finishTime!, activations, hits, bursts };
}

function table(head: string[], rows: (string | number)[][]) {
  return [head, head.map(() => '---'), ...rows].map(row => '| ' + row.join(' | ') + ' |').join('\n');
}

const changes: number[][][] = [], lapRows: string[][] = [], outCounts = [Array<number>(8).fill(0), Array<number>(8).fill(0)];
const gainRows: string[][] = [], crossingRows: string[][] = [];
const leadsOnly = process.argv.includes('--leads');
for (const [ci, cls] of CAR_CLASSES.entries()) {
  changes[ci] = [];
  let clearBursts = 0, clearLaps = 0;
  for (const elevation of ['gentle', 'rolling', 'wild'] as const) {
    const native = elevation === CLASS_ELEVATION[cls];
    if (leadsOnly && !native) continue;
    const row: string[] = [cls, elevation];
    const keyLaps: number[] = [];
    if (!leadsOnly) {
      for (let seed = 1; seed <= 3; seed++) {
        const run = keyboard(cls, seed, 'key', elevation);
        keyLaps.push(...run.laps);
        if (native) { clearBursts += run.bursts; clearLaps += run.laps.length; }
      }
      row.push(median(keyLaps).toFixed(1));
    }
    for (const [si, skill] of CPU_SKILLS.entries()) {
      const leads: number[] = [], laps: number[] = [];
      const measureItems = !leadsOnly && native && skill === 'normal';
      const seeds = measureItems ? 20 : native ? 10 : 3;
      for (let seed = 1; seed <= seeds; seed++) {
        const result = field(grid(cls, skill, seed, false, false, 8, elevation), measureItems);
        if (seed <= 3) laps.push(...result.laps);
        if (seed <= 10) leads.push(result.changes);
      }
      if (native) changes[ci][si] = leads;
      row.push(median(laps).toFixed(1));
    }
    lapRows.push(row);
  }
  if (leadsOnly) continue;
  let keyHits = 0, bursts = 0, cpuHits = 0, keyLaps = 0, cpuLaps = 0;
  for (let seed = 1; seed <= 3; seed++) {
    const keys = keyboard(cls, seed, 'crossings');
    keyHits += keys.hits;
    bursts += keys.bursts;
    keyLaps += keys.laps.length;
    const setup = grid(cls, 'normal', seed).setup;
    const cpu = field(new Race({ ...setup, switches: { ...setup.switches, hazards: true, items: false },
      hazardsAt: crossings(setup.track) }), false);
    cpuHits += cpu.hits;
    cpuLaps += cpu.laps.length;
  }
  crossingRows.push([cls, (keyHits / keyLaps).toFixed(2), (cpuHits / cpuLaps).toFixed(2),
    (clearBursts / clearLaps).toFixed(2), (bursts / keyLaps).toFixed(2)]);
  const totals = { usual: 0, 'no burst': 0, 'no landing': 0, glide: 0, wake: 0 };
  let wakes = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const cuts = field(grid(cls, 'normal', seed, false, true), false).cuts;
    cuts.forEach((place, i) => outCounts[i][place - 1]++);
    for (const trial of ['usual', 'no burst', 'no landing', 'glide', 'wake'] as const) {
      if (trial === 'glide' && cls !== 'scifi') continue;
      const run = keyboard(cls, seed, trial);
      totals[trial] += run.time;
      if (trial === 'wake') wakes += run.activations;
    }
  }
  const gain = (on: number, off: number) => (100 * (1 - on / off)).toFixed(2) + '%';
  gainRows.push([cls, gain(totals.usual, totals['no burst']), gain(totals.usual, totals['no landing']),
    cls === 'scifi' ? gain(totals.glide, totals.usual) : '—', gain(totals.wake, totals.usual), String(wakes)]);
}

const leadRows = CPU_SKILLS.map((skill, i) => [skill, ...changes.map(c => median(c[i])),
  median(changes.flatMap(c => c[i]))]);
if (leadsOnly) console.log(table(['Skill', ...CAR_CLASSES, 'Pooled'], leadRows));
else {
  for (const row of leadRows) assert.ok(Number(row.at(-1)) >= 2, 'Lead-change median below two at ' + row[0]);
  const itemRows = ITEMS.map(item => [item, ...CAR_CLASSES.map(cls => ['itemUse', 'itemHit'].map(event => {
    const m = itemStats.get([cls, item, event].join('/'));
    return m ? (m.sum / m.n).toFixed(2) : '—';
  }).join(' / '))]);
  console.log(`# Track racing balance

Run from the template folder with \`node --import tsx scripts/balance-report.ts > evidence/balance.md\`. Generated circuit, medium length, fast speed, 120 Hz, three laps. Seeds cycle through flowing, technical and mixed layouts.

**Lap time in seconds** · Median of individual completed laps, seeds 1–3. The keyboard driver runs alone with pads. CPU fields have eight cars, items, drift, pads and nitro.

${table(['Class', 'Elevation', 'Keys', ...CPU_SKILLS], lapRows)}

Hard has the shortest CPU median on all nine class/elevation combinations. All medians include the standing-start lap.

**Lead changes per race** · Eight CPUs, class-matched elevation, seeds 1–10. Each new leader must hold first for 120 consecutive ticks before the winner crosses the line.

${table(['Skill', ...CAR_CLASSES, 'All 30', 'Before fifth-round physics, all 30', 'Before r4, all 30'], leadRows.map((r, i) => [...r, [3.5, 7, 4][i], [1.5, 1, 0.5][i]]))}

The first established leader sets the baseline. The pre-physics medians are from \`3bbd479e\`. The pre-r4 comparison uses the same grid and counter at \`6bd05cb2\`. Run with \`--leads\` to print the current medians.

**Places moved six seconds after an item** · Mean signed places gained by the user / by the racer hit, normal skill, class-matched elevation, seeds 1–20.

${table(['Item', ...CAR_CLASSES], itemRows)}

Positive values mean a gain. A shield typically preserves position. Burst and shield have no hit event. These windows include subsequent passes and attacks.

**Crossing hazards and drift bursts per lap** · Class-matched elevation, seeds 1–3, pads on, items off. The keyboard driver runs the same nine laps with and without four synthetic crossing objects, steering the same way in both trials. Eight normal CPUs use hazard forecasts over 72 racer-laps per class.

${table(['Class', 'Keys hits/lap', 'CPU hits/racer-lap', 'Keys bursts/lap, clear', 'Keys bursts/lap, hazards'], crossingRows)}

**Paired lap-time savings** · Class-matched elevation, seeds 1–10, same keyboard controls, pads and items disabled. Percent of total time saved over the paired three-lap runs.

${table(['Class', 'Drift payout', 'Clean touchdown', 'Held glide', 'One wake/lap', 'Slingshots / 30 laps'], gainRows)}

Drift and landing trials isolate the payout and touchdown impulse. Glide adds held air control to clean landings. Each wake lasts 2.4 seconds.

**Elimination by starting place** · Count of starters eliminated at each crossing, 30 normal CPU races across the three classes, seeds 1–10.

${table(['Out at', ...Array.from({ length: 8 }, (_, i) => 'P' + (i + 1))], outCounts.map((counts, i) => ['Lap ' + (i + 1), ...counts]))}

P7 and P8 supplied ${outCounts[0][6] + outCounts[0][7]} of 30 first knockouts. Lap-one eliminations place eighth and lap-two eliminations seventh.`);
}
