// The track query (seam: src/seams/track.ts). Between samples i and i + 1 the road is the bilinear patch
// P(t, o) = c(t) + o * r(t), with c and r (centre and unit right vector at the samples) linear in t: the road, kerb
// and wall meshes are built from the same patches, so a car's track-space position matches what is drawn exactly.
// `locate` inverts the patch: eliminating o leaves a quadratic in t. With a hint it walks one or two patches; without
// one it looks the patch up in a grid built once.
import type { Surface } from '../seams/ids';
import type { Track, TrackFrame, TrackPoint, TrackQuery } from '../seams/track';

const CELL = 16;
/** Heights of the drawn kerb top and verge relative to the road (src/world/road.ts). */
export const KERB_TOP = 0.07;
export const VERGE_DROP = 0.09;

export function emptyPoint(): TrackPoint {
  return {
    index: 0, fraction: 0, distance: 0, offset: 0, height: 0, normalX: 0, normalY: 1, normalZ: 0, forwardX: 0, forwardZ: -1,
    rightX: 1, rightZ: 0, yaw: 0, surface: 'road', halfWidth: 0, wallLeft: 0, wallRight: 0, bank: 0, grade: 0,
  };
}

export function emptyFrame(): TrackFrame {
  return { x: 0, y: 0, z: 0, yaw: 0, forwardX: 0, forwardZ: -1, rightX: 1, rightZ: 0, bank: 0, halfWidth: 0 };
}

export function createTrackQuery(track: Track): TrackQuery {
  const { count: n, step, lap, x, z, y, bank, halfWidth, wallLeft, wallRight, rightX, rightZ, kerbLeft, kerbRight } = track;
  const pads = track.data.pads.slice().sort((a, b) => a.distance - b.distance);
  const lineOffset = track.data.line.offset, lineSpeed = track.data.line.speed;
  // Side ramps: a kicker on part of the road only, so its height lives here, not in the centre line.
  const sideRamps = track.data.ramps.filter(r => r.kind === 'side' && r.from !== undefined && r.to !== undefined);
  const SIDE_BEVEL = 0.8;
  /** Height above the road of any side ramp at (d, o), and its slope along the road. */
  function sideBump(d: number, o: number): [number, number] {
    for (let k = 0; k < sideRamps.length; k++) {
      const r = sideRamps[k];
      const t = d - r.distance;
      if (t < 0 || t > r.length) continue;
      const lat = o < r.from! ? 1 - (r.from! - o) / SIDE_BEVEL : o > r.to! ? 1 - (o - r.to!) / SIDE_BEVEL : 1;
      if (lat <= 0) continue;
      const u = t / r.length;
      const h = r.height * (u * u * (3 - 2 * u) * 0.35 + u * 0.65);
      const slope = (r.height * ((6 * u - 6 * u * u) * 0.35 + 0.65)) / r.length;
      return [h * lat, slope * lat];
    }
    return [0, 0];
  }

  // Grid of patches: each patch is listed in every cell its walls' box touches.
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < n; i++) { minX = Math.min(minX, x[i]); maxX = Math.max(maxX, x[i]); minZ = Math.min(minZ, z[i]); maxZ = Math.max(maxZ, z[i]); }
  let reach = 0;
  for (let i = 0; i < n; i++) reach = Math.max(reach, wallLeft[i], wallRight[i]);
  reach += 6;
  const ox = minX - reach - CELL, oz = minZ - reach - CELL;
  const cols = Math.ceil((maxX - ox + reach + CELL) / CELL) + 1, rows = Math.ceil((maxZ - oz + reach + CELL) / CELL) + 1;
  const cells: number[][] = Array.from({ length: cols * rows }, () => []);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const pad = Math.max(wallLeft[i], wallRight[i], wallLeft[j], wallRight[j]) + 6;
    const c0 = Math.floor((Math.min(x[i], x[j]) - pad - ox) / CELL), c1 = Math.floor((Math.max(x[i], x[j]) + pad - ox) / CELL);
    const r0 = Math.floor((Math.min(z[i], z[j]) - pad - oz) / CELL), r1 = Math.floor((Math.max(z[i], z[j]) + pad - oz) / CELL);
    for (let c = Math.max(0, c0); c <= Math.min(cols - 1, c1); c++) for (let r = Math.max(0, r0); r <= Math.min(rows - 1, r1); r++) cells[r * cols + c].push(i);
  }

  // Solve patch i for (t, o); results in solvedT / solvedO.
  let solvedT = 0, solvedO = 0;
  function solve(i: number, px: number, pz: number): void {
    const j = i + 1 === n ? 0 : i + 1;
    const qx = px - x[i], qz = pz - z[i];
    const dcx = x[j] - x[i], dcz = z[j] - z[i];
    const rix = rightX[i], riz = rightZ[i];
    const drx = rightX[j] - rix, drz = rightZ[j] - riz;
    // cross(q - t dc, r_i + t dr) = 0  ->  A t^2 + B t + C = 0
    const A = -(dcx * drz - dcz * drx);
    const B = qx * drz - qz * drx - (dcx * riz - dcz * rix);
    const C = qx * riz - qz * rix;
    let t: number;
    if (Math.abs(A) < 1e-9 * Math.max(1, Math.abs(B))) t = Math.abs(B) > 1e-12 ? -C / B : 0;
    else {
      const disc = B * B - 4 * A * C;
      if (disc < 0) t = -B / (2 * A);
      else {
        const s = Math.sqrt(disc);
        const q = -0.5 * (B + (B >= 0 ? s : -s));
        const t1 = q / A, t2 = Math.abs(q) > 1e-12 ? C / q : t1;
        t = Math.abs(t1 - 0.5) < Math.abs(t2 - 0.5) ? t1 : t2;
      }
    }
    const rx = rix + t * drx, rz = riz + t * drz;
    const ex = qx - t * dcx, ez = qz - t * dcz;
    solvedT = t;
    solvedO = (ex * rx + ez * rz) / (rx * rx + rz * rz);
  }

  function fill(out: TrackPoint, i: number, t: number, o: number): TrackPoint {
    const j = i + 1 === n ? 0 : i + 1;
    const f = t < 0 ? 0 : t > 1 ? 1 : t;
    const dcx = x[j] - x[i], dcz = z[j] - z[i], len = Math.hypot(dcx, dcz) || 1;
    const fx = dcx / len, fz = dcz / len;
    let rx = rightX[i] + f * (rightX[j] - rightX[i]), rz = rightZ[i] + f * (rightZ[j] - rightZ[i]);
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl; rz /= rl;
    const b = bank[i] + f * (bank[j] - bank[i]);
    const tb = Math.tan(b);
    const d0 = (i + f) * step;
    const [bump, bumpSlope] = sideRamps.length ? sideBump(d0 >= lap ? d0 - lap : d0, o) : [0, 0];
    const grade = (y[j] - y[i]) / step + bumpSlope;
    const hw = halfWidth[i] + f * (halfWidth[j] - halfWidth[i]);
    // Normal = cross(right3, forward3) with right3 = (rx, -tan(bank), rz), forward3 = (fx, grade, fz).
    const r3y = -tb;
    let nx = r3y * fz - rz * grade, ny = rz * fx - rx * fz, nz = rx * grade - r3y * fx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const d = (i + f) * step;
    out.index = i;
    out.fraction = f;
    out.distance = d >= lap ? d - lap : d;
    out.offset = o;
    out.height = y[i] + f * (y[j] - y[i]) - o * tb + bump;
    out.normalX = nx; out.normalY = ny; out.normalZ = nz;
    out.forwardX = fx; out.forwardZ = fz;
    out.rightX = rx; out.rightZ = rz;
    out.yaw = Math.atan2(-fx, -fz);
    out.halfWidth = hw;
    out.wallLeft = wallLeft[i] + f * (wallLeft[j] - wallLeft[i]) + o;
    out.wallRight = wallRight[i] + f * (wallRight[j] - wallRight[i]) - o;
    out.bank = b;
    out.grade = grade;
    const kerb = o > 0 ? kerbRight[i] : kerbLeft[i];
    out.surface = surfaceAt(out.distance, o, hw, kerb);
    // The drawn kerb rises to KERB_TOP at its outer edge; the verge lies VERGE_DROP below the road.
    if (out.surface === 'kerb') out.height += (KERB_TOP * (Math.abs(o) - hw)) / kerb;
    else if (out.surface === 'rough') out.height -= VERGE_DROP;
    return out;
  }

  function surfaceAt(d: number, o: number, hw: number, kerb: number): Surface {
    const a = Math.abs(o);
    if (a > hw) return a <= hw + kerb ? 'kerb' : 'rough';
    for (let k = 0; k < pads.length; k++) {
      const p = pads[k];
      if (p.distance > d) break;
      if (d <= p.distance + p.length && Math.abs(o - p.offset) <= p.width / 2) return 'pad';
    }
    return 'road';
  }

  function locate(px: number, pz: number, hint?: number, out: TrackPoint = emptyPoint(), py?: number): TrackPoint {
    if (hint !== undefined && hint >= 0 && hint < n) {
      let i = hint | 0;
      let bestI = -1, bestT = 0, bestO = 0, bestMiss = Infinity;
      for (let k = 0; k < 12; k++) {
        solve(i, px, pz);
        if (solvedT >= 0 && solvedT <= 1) return fill(out, i, solvedT, solvedO);
        const miss = solvedT < 0 ? -solvedT : solvedT - 1;
        if (miss < bestMiss) { bestMiss = miss; bestI = i; bestT = solvedT; bestO = solvedO; }
        i = solvedT < 0 ? (i === 0 ? n - 1 : i - 1) : i + 1 === n ? 0 : i + 1;
      }
      // A point beyond the centre of a tight corner: fall through to the grid, else take the nearest patch.
      const found = search(px, pz, py);
      if (found >= 0) return fill(out, found, solvedT, solvedO);
      return fill(out, bestI, bestT, bestO);
    }
    const found = search(px, pz, py);
    if (found >= 0) return fill(out, found, solvedT, solvedO);
    // Far outside the walls: the nearest sample.
    let best = 0, bestD = Infinity;
    for (let i = 0; i < n; i++) { const d = (x[i] - px) ** 2 + (z[i] - pz) ** 2; if (d < bestD) { bestD = d; best = i; } }
    solve(best, px, pz);
    return fill(out, best, solvedT, solvedO);
  }

  /**
   * The patch whose t is inside [0, 1] and whose walls contain the point (walls of different parts never overlap, so
   * there is at most one); failing that, the one the point is least beyond the walls of. Leaves t and o in
   * solvedT / solvedO.
   */
  function search(px: number, pz: number, py?: number): number {
    const c = Math.floor((px - ox) / CELL), r = Math.floor((pz - oz) / CELL);
    if (c < 0 || r < 0 || c >= cols || r >= rows) return -1;
    let best = -1, bestT = 0, bestO = 0, bestBeyond = Infinity;
    for (const i of cells[r * cols + c]) {
      solve(i, px, pz);
      if (solvedT < -1e-9 || solvedT > 1 + 1e-9) continue;
      const j = i + 1 === n ? 0 : i + 1;
      const left = wallLeft[i] + solvedT * (wallLeft[j] - wallLeft[i]);
      const right = wallRight[i] + solvedT * (wallRight[j] - wallRight[i]);
      let beyond = solvedO < -left ? -left - solvedO : solvedO > right ? solvedO - right : -1 / (1 + Math.abs(solvedO));
      // Over a crossing two patches contain the point: with a height, the level nearest it wins.
      if (beyond < 0 && py !== undefined) {
        const h = y[i] + solvedT * (y[j] - y[i]) - solvedO * Math.tan(bank[i] + solvedT * (bank[j] - bank[i]));
        beyond = -1 / (1 + Math.abs(h - py) * 10);
      }
      if (beyond < bestBeyond) { best = i; bestT = solvedT; bestO = solvedO; bestBeyond = beyond; }
    }
    solvedT = bestT;
    solvedO = bestO;
    return best;
  }

  function pointAt(distance: number, offset: number, out: TrackFrame = emptyFrame()): TrackFrame {
    let d = distance % lap;
    if (d < 0) d += lap;
    const u = d / step;
    const i = Math.min(n - 1, Math.floor(u)), j = i + 1 === n ? 0 : i + 1, f = u - i;
    let rx = rightX[i] + f * (rightX[j] - rightX[i]), rz = rightZ[i] + f * (rightZ[j] - rightZ[i]);
    const rl = Math.hypot(rx, rz) || 1;
    const dcx = x[j] - x[i], dcz = z[j] - z[i], len = Math.hypot(dcx, dcz) || 1;
    const b = bank[i] + f * (bank[j] - bank[i]);
    out.x = x[i] + f * dcx + offset * rx;
    out.z = z[i] + f * dcz + offset * rz;
    out.y = y[i] + f * (y[j] - y[i]) - offset * Math.tan(b);
    rx /= rl; rz /= rl;
    out.forwardX = dcx / len;
    out.forwardZ = dcz / len;
    out.rightX = rx;
    out.rightZ = rz;
    out.yaw = Math.atan2(-out.forwardX, -out.forwardZ);
    out.bank = b;
    out.halfWidth = halfWidth[i] + f * (halfWidth[j] - halfWidth[i]);
    return out;
  }

  function lineAt(distance: number, out = { offset: 0, speed: 0 }) {
    let d = distance % lap;
    if (d < 0) d += lap;
    const u = d / step;
    const i = Math.min(n - 1, Math.floor(u)), j = i + 1 === n ? 0 : i + 1, f = u - i;
    out.offset = lineOffset[i] + f * (lineOffset[j] - lineOffset[i]);
    out.speed = lineSpeed[i] + f * (lineSpeed[j] - lineSpeed[i]);
    return out;
  }

  const ahead = (from: number, to: number) => { const d = (to - from) % lap; return d < 0 ? d + lap : d; };

  return { track, locate, pointAt, lineAt, ahead };
}
