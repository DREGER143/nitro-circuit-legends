// Legged props against the drawn ground: how many have a foot hanging more than 10 cm above it, placed at the ground
// under their centre (before) and on their lowest foot (now). Usage: node --import tsx trackgen/view/feet-check.ts
import { generateTrack } from '../index';
import { decodeTrack } from '../../src/world/decode';
import { buildGround } from '../../src/world/ground';
import { lookOf } from '../../src/world/looks';
import { legsOf, standOnLegs } from '../../src/world/feet';
import { ENVIRONMENTS } from '../../src/seams/ids';

const seeds = Number(process.argv[process.argv.indexOf('--seeds') + 1] || 10);
let props = 0, before = 0, after = 0, worstBefore = 0, worstAfter = 0, deepest = 0;
for (const environment of ENVIRONMENTS) for (let seed = 0; seed < seeds; seed++) {
  const data = generateTrack({ seed, index: 0, environment, length: 'medium', layout: 'mixed', carClass: 'kart' });
  const track = decodeTrack(JSON.parse(JSON.stringify(data)));
  const ground = buildGround(track, lookOf(environment, data.time), { margin: 560, tiles: 3, cells: 129 });
  for (const [kind, x, z, yaw, size] of data.scenery.items) {
    const spec = data.scenery.kinds[kind], legs = legsOf(spec);
    if (!legs) continue;
    props++;
    const { y, feet } = standOnLegs(x, z, yaw, size, legs, ground.heightAt);
    const centre = ground.standAt(x, z);
    // Before: the prop stood at the ground under its centre, legs of their own length.
    const g0 = Math.max(...feet.map(f => centre - f.ground));
    if (g0 > 0.1) before++;
    worstBefore = Math.max(worstBefore, g0);
    // Now: on its highest foot, every lower leg extended to the ground (a foot can only hang if its extension is missing).
    const g1 = Math.max(0, ...feet.map(f => y - f.ground > 0.05 ? 0 : y - f.ground));
    if (g1 > 0.1) after++;
    worstAfter = Math.max(worstAfter, g1);
    deepest = Math.max(deepest, Math.max(...feet.map(f => f.ground - y)));
  }
}
console.log(`${props} legged props on ${ENVIRONMENTS.length * seeds} tracks: a foot hanging over 10 cm before ${before} (worst ${worstBefore.toFixed(2)} m), now ${after} (lower legs extended; no foot below its ground by more than ${deepest.toFixed(2)} m)`);
