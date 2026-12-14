import { lapStraights } from './scenery-landmarks';
import { prop, type Site } from './scenery-site';
import { pick, type Rng } from './rng';

/** The midpoint is above a straight. Test both foundations and the full aerial corridor against other arms. */
export function cableCrossing(site: Site) {
  const { c, e } = site;
  const gaps = [...lapStraights(c), { start: c.startStraightEnd - c.straights[0], length: c.straights[0] }];
  for (const g of gaps) for (let offset = g.length - 5; offset > 1; offset -= 2) {
    const d = g.start + offset, i = site.index(d);
    if (Math.min(i, c.count - i) * c.step < 18 || !site.overheadClear(d, 7) || Math.abs(c.curvature[i]) > 0.00001) continue;
    const rx = e.rightX[i], rz = e.rightZ[i];
    const bias = (e.wallRight[i] - e.wallLeft[i]) / 2, x = c.x[i] + bias * rx, z = c.z[i] + bias * rz;
    for (const extra of [17, 11, 7]) {
      const half = (e.wallRight[i] + e.wallLeft[i]) / 2 + extra;
      const feet = [-1, 1].map(sign => ({ x: x + sign * half * rx, z: z + sign * half * rz, radius: 3.25 }));
      if (!site.feetClear(feet)) continue;
      let clear = true;
      for (let j = 0; j < c.count; j++) {
        const steps = Math.abs(j - i);
        if (Math.min(steps, c.count - steps) * c.step < Math.max(e.wallLeft[i], e.wallRight[i], e.wallLeft[j], e.wallRight[j]) + 8) continue;
        const dx = c.x[j] - x, dz = c.z[j] - z, reach = Math.max(e.wallLeft[j], e.wallRight[j]);
        if (Math.abs(dx * rz - dz * rx) < reach + 6 && Math.abs(dx * rx + dz * rz) < half + reach) { clear = false; break; }
      }
      if (!clear) continue;
      const lift = prop('cable-pylon', { carrier: 'chair', span: half * 2, height: 19 * Math.sqrt(site.scale), animate: true }, 0, 27, 1650);
      if (site.add(lift, x, z, Math.atan2(-rz, rx), 1, feet, 0)) return;
    }
  }
}

export function alpineVillage(site: Site, r: Rng) {
  const { c } = site;
  const out = -Math.sign(c.curvature.reduce((sum, k) => sum + k, 0)) || 1;
  const huts = ['#a13c39', '#3c7c89'].map(trim => prop('chalet', { kind: 'skate hut', trim }, 6.9, 4.5, 630, 3.4));
  const homes = ['#ae443f', '#287c81', '#d09a42'].map(siding => prop('chalet', { trim: '#eee0bf', siding }, 4.9, 8.2, 1080, 4.9));
  const pines = [3, 8, 17, 28].map(seed => prop('snow-pine', { seed, kind: 'woodland' }, 3.65, 13, 205));
  const drifts = [3, 6].map(seed => prop('snow-bank', { seed }, 4.6, 2.6, 144));
  // Face the jump's side profile towards drivers braking for the first major turn.
  const jump = prop('chalet', { kind: 'jump lodge', trim: '#c3413b' }, 2.6, 16, 1200, 19);
  const bends = c.pieces.filter(p => p.angle >= 55);
  jumpSite: for (const bend of bends) for (const delta of [13, 6, 22]) for (const back of [18, 29, 43, 62]) {
    const f = site.frame(bend.from + delta, -bend.dir, back);
    const approach = site.index(bend.from - 40 * site.scale);
    const yaw = Math.atan2(c.x[approach] - f.x, c.z[approach] - f.z);
    if (!site.inLoop(f.x, f.z) && site.add(jump, f.x, f.z, yaw, 1.13, undefined, 0)) break jumpSite;
  }
  const timing = prop('chalet', { kind: 'timing hut', siding: '#b53e39', trim: '#235e78' }, 3.3, 6, 1110, 4.05);
  for (const [station, side] of [[-21, out], [-42, -out]]) {
    booth: for (const shift of [0, -6, 8, -17]) for (const back of [6.5, 10, 16, 24]) {
      const f = site.frame(station + shift, side, back);
      if (site.add(timing, f.x, f.z, f.yaw, 1, undefined, 0)) break booth;
    }
  }
  const crags = [3, 19].map(seed => prop('snow-bank', { kind: 'outcrop', seed }, 10.6, 6.3, 300));
  // Group rock strata at the outside shoulder of each bend. Leave open windows on the lake side.
  for (const [i, bend] of bends.entries()) for (let k = 0; k < 4; k++) {
    const f = site.frame(bend.from + (bend.to - bend.from) * k / 3, -bend.dir, [19, 37, 53, 26][k]);
    if (!site.inLoop(f.x, f.z)) site.add(crags[(k + i) % 2], f.x, f.z, f.yaw + k * 0.41, [1.1, 1.65, 2.1, 0.85][k]);
  }
  // Cluster homes in small villages. Their balconies and gables look back towards the course.
  for (const fraction of [0.26, 0.51, 0.71]) {
    for (let k = 0; k < 12; k++) {
      const along = (r() + r() - 1) * 57, setback = 14 + r() * 30 + along * 0.18;
      const f = site.frame(c.lap * fraction + along, out, setback);
      site.add(pick(r, homes), f.x, f.z, f.yaw + (r() - 0.5) * 0.48, 0.95 + r() * 0.3, undefined, k < 3 ? 0 : undefined);
    }
  }
  // Find the inside bank by winding, including the second lobe of a figure-eight.
  for (let k = 0; k < 4; k++) for (let j = 0; j < 20; j++) {
    const d = c.lap * (k / 4 + j / 80);
    let placed = false;
    for (const side of [-out, out]) {
      const f = site.frame(d, side, 31 + j % 4 * 2.5);
      if (!site.inLoop(f.x, f.z) || site.wallClearance(f.x, f.z) < 26) continue;
      placed = site.add(huts[k % 2], f.x, f.z, f.yaw + Math.PI, 1, undefined, 0);
      if (placed) break;
    }
    if (placed) break;
  }
  for (let k = 0; k < 78; k++) {
    const f = site.frame(c.lap * (k + r()) / 78, r() < 0.5 ? -1 : 1, 5 + r() * 10);
    site.add(pick(r, drifts), f.x, f.z, f.yaw + r() * 3, 0.65 + 0.55 * r());
  }
  // Work around the entire lap before filling another depth band. Keep the open ice clear of trees.
  for (let k = 0; k < 100; k++) {
    const d = c.lap * (k + r()) / 100, side = k % 3 ? out : -out;
    for (let j = 0; j < 10; j++) {
      const setback = j < 6 ? 8 + r() * 49 : j < 9 ? 52 + r() * 68 : 132 + r() * 140;
      const f = site.frame(d + (r() - 0.5) * 31, side, setback);
      const scale = (j === 9 ? 0.72 : 1) * (0.82 + r() * 0.75);
      if (site.inLoop(f.x, f.z) && (setback > 22 || j % 3 !== 0)) continue;
      site.add(pick(r, pines), f.x, f.z, r() * 6.28, scale);
    }
  }
}
