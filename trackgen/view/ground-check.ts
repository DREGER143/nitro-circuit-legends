// Drawn ground against the query: everywhere a car can go (inside the walls), the drawn ground triangles must stand
// below locate().height. Usage: node --import tsx trackgen/view/ground-check.ts [--seeds 10] [--env all] [--files a.json,...]
import { readFileSync } from 'node:fs';
import { generateTrack } from '../index';
import { decodeTrack } from '../../src/world/decode';
import { createTrackQuery, emptyPoint } from '../../src/world/query';
import { buildGround } from '../../src/world/ground';
import { lookOf } from '../../src/world/looks';
import type { Track } from '../../src/seams/track';
import { CLASS_ELEVATION, type CarClass, type Environment } from '../../src/seams/ids';

const arg = (name: string, fallback: string) => { const k = process.argv.indexOf(`--${name}`); return k > 0 ? process.argv[k + 1] : fallback; };
const seeds = Number(arg('seeds', '10'));
const envs = (arg('env', 'circuit,canyon,coast,neon')).split(',') as Environment[];
const classes = (arg('class', 'kart')).split(',') as CarClass[];
const files = arg('files', '').split(',').filter(Boolean);

function check(track: Track, label: string, phone: boolean): { worst: number; at: string } {
  const look = lookOf(track.data.environment, track.data.time ?? 'auto');
  const ground = buildGround(track, look, { margin: phone ? 420 : 560, tiles: 3, cells: phone ? 87 : 129 });
  // Every drawn triangle into a coarse grid of buckets.
  const B = 8, buckets = new Map<string, number[][]>();
  for (const g of ground.tiles) {
    const pos = g.getAttribute('position').array as ArrayLike<number>;
    const idx = g.getIndex()?.array as ArrayLike<number> | undefined;
    const count = idx ? idx.length : pos.length / 3;
    for (let t = 0; t < count; t += 3) {
      const v = [0, 1, 2].map(k => { const i = idx ? idx[t + k] : t + k; return [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]]; });
      const minX = Math.floor(Math.min(v[0][0], v[1][0], v[2][0]) / B), maxX = Math.floor(Math.max(v[0][0], v[1][0], v[2][0]) / B);
      const minZ = Math.floor(Math.min(v[0][2], v[1][2], v[2][2]) / B), maxZ = Math.floor(Math.max(v[0][2], v[1][2], v[2][2]) / B);
      const tri = v.flat();
      for (let a = minX; a <= maxX; a++) for (let b = minZ; b <= maxZ; b++) {
        const key = `${a},${b}`; let list = buckets.get(key); if (!list) buckets.set(key, list = []); list.push(tri);
      }
    }
  }
  const drawnAt = (px: number, pz: number): number => {
    let best = -Infinity;
    for (const t of buckets.get(`${Math.floor(px / B)},${Math.floor(pz / B)}`) ?? []) {
      const [x0, y0, z0, x1, y1, z1, x2, y2, z2] = t;
      const d = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
      if (Math.abs(d) < 1e-9) continue;
      const l0 = ((z1 - z2) * (px - x2) + (x2 - x1) * (pz - z2)) / d, l1 = ((z2 - z0) * (px - x2) + (x0 - x2) * (pz - z2)) / d, l2 = 1 - l0 - l1;
      if (l0 < -1e-6 || l1 < -1e-6 || l2 < -1e-6) continue;
      best = Math.max(best, l0 * y0 + l1 * y1 + l2 * y2);
    }
    return best;
  };
  const query = createTrackQuery(track);
  const p = emptyPoint();
  let worst = -Infinity, at = '';
  const { count: n, x, z, y, rightX, rightZ, wallLeft, wallRight } = track;
  for (let i = 0; i < n; i++) {
    for (let o = -wallLeft[i]; o <= wallRight[i]; o += 0.5) {
      const px = x[i] + o * rightX[i], pz = z[i] + o * rightZ[i];
      query.locate(px, pz, i, p, y[i]);
      if (p.surface === 'air') continue;
      const gap = drawnAt(px, pz) - p.height;
      if (gap > worst) { worst = gap; at = `${label} ${phone ? 'phone' : 'desktop'} d=${(i * track.data.step).toFixed(0)} o=${o.toFixed(1)} bank=${(track.bank[i] * 180 / Math.PI).toFixed(0)}deg`; }
    }
  }
  return { worst, at };
}

const results: { worst: number; at: string }[] = [];
for (const file of files) {
  const track = decodeTrack(JSON.parse(readFileSync(file, 'utf8')));
  for (const phone of [false, true]) results.push(check(track, file.split('/').pop()!, phone));
}
for (const environment of files.length ? [] : envs) for (const carClass of classes) for (let seed = 0; seed < seeds; seed++) {
  const data = generateTrack({ seed, index: 0, environment, length: 'medium', layout: 'mixed', carClass, elevation: CLASS_ELEVATION[carClass] });
  const track = decodeTrack(JSON.parse(JSON.stringify(data)));
  for (const phone of [false, true]) results.push(check(track, `${environment}-${carClass}-s${seed}`, phone));
}
results.sort((a, b) => b.worst - a.worst);
for (const r of results.slice(0, 6)) console.log(`${r.worst.toFixed(2)} m  ${r.at}`);
const over = results.filter(r => r.worst > -0.05).length;
console.log(`${results.length} builds, ${over} with drawn ground within 5 cm of or above the query inside the walls`);
