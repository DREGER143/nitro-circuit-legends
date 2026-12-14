import { prop, type Site } from './scenery-site';
import { bendVista, lapStraights } from './scenery-landmarks';
import { pick, type Rng } from './rng';

/** Follow the back straight's sightline to the outer wall, even when another lobe lies beyond the bend. */
export function calderaRim(site: Site) {
  const { c, e } = site, back = lapStraights(c)[0];
  if (!back) return;
  const i = site.index(back.start + back.length - 2);
  const fx = e.rightZ[i], fz = -e.rightX[i];
  const fall = prop('lava-fall', {}, 117, 45, 520);
  const station = prop('observatory', {}, 18, 19, 600);
  // A breached cone with an incandescent lip and a plume marks the approach to
  // the reversal between switchbacks. Its dark base reaches into the caldera floor.
  const cone = prop('steam-vent', { kind: 'cinder cone', animate: true }, 19, 31, 480);
  const hairpins = c.pieces.filter(p => p.kind === 'hairpin');
  const reversal = hairpins.find((p, i) => i > 0 && p.dir !== hairpins[i - 1].dir) ?? hairpins[0];
  if (reversal) bendVista(site, cone, reversal.from - 30 * site.scale, reversal.dir * 0.32, 4.9);
  for (const [p, across, clearance, size] of [[fall, 0, 145, 1.25], [station, 55, 280, 1.5]] as const) {
    for (let ahead = clearance; ahead < c.lap + 450; ahead += 12) {
      const x = c.x[i] + ahead * fx + across * e.rightX[i], z = c.z[i] + ahead * fz + across * e.rightZ[i];
      if (site.inLoop(x, z) || site.wallClearance(x, z) < clearance) continue;
      if (site.add(p, x, z, Math.atan2(-fx, -fz), size, undefined, 0)) break;
    }
  }
}

export function craterFloor(site: Site, r: Rng) {
  const { c } = site;
  const spires = [2, 11, 19].map(seed => prop('obsidian-spire', { seed }, 8.9, 22, 90));
  const blocks = [6, 17].map(seed => prop('obsidian-spire', { seed, kind: 'boulder' }, 7.4, 4.7, 90));
  const snags = [2, 4, 6].map(seed => prop('dead-tree', { seed }, 4.3, 10, 320));
  const melt = prop('lava-pool', { animate: true, seed: 4 }, 7.8, 1.5, 225);
  const vent = prop('steam-vent', { animate: true }, 3.0, 6.5, 160);
  const out = -Math.sign(c.curvature.reduce((a, k) => a + k, 0)) || 1;
  // Enclose the entire pool in a checked footprint. The vents sit on land, independent of the lava lake.
  for (let k = 0; k < 8; k++) {
    const p = k % 2 ? vent : melt;
    let placed = false;
    for (const extra of [0, 7, -8, 15, 27, -26]) {
      for (const side of [out, -out]) {
        const f = site.frame(c.lap * (k + 0.65) / 8 + extra, side, p === melt ? 13 : 9);
        if (site.add(p, f.x, f.z, f.yaw + r() * 0.6, 1 + r() * 0.24, undefined, 0)) { placed = true; break; }
      }
      if (placed) break;
    }
  }
  for (let k = 0; k < 100; k++) {
    const d = c.lap * (k + r()) / 100;
    for (let j = 0; j < 4; j++) {
      const far = j === 3, side = r() < 0.72 ? out : -out;
      const p = far || j === 1 ? pick(r, spires) : j === 0 ? pick(r, blocks) : pick(r, snags);
      const f = site.frame(d + 12 * (r() - 0.5), side, far ? 74 + r() * 92 : 7 + r() * (j === 1 ? 43 : 28));
      if (site.inLoop(f.x, f.z) && site.wallClearance(f.x, f.z) > 32) continue;
      site.add(p, f.x, f.z, r() * 6.28, far ? 1.15 + r() * 1.65 : 0.58 + r() * 0.8);
    }
  }
}
