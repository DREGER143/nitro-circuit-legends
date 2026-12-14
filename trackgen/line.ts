// The racing line: an elastic band pulled tight inside the road (it cuts apexes and uses the full width), then a
// speed profile from the line's curvature with braking before corners and acceleration out of them.
import type { CentreLine } from './centre';
import type { ClassShape } from './classes';
import type { Edges } from './edges';

export interface Line {
  offset: Float64Array;
  speed: Float64Array;
  /** Estimated lap time at the target speeds, seconds. */
  lapTime: number;
  /** Slowest target speed on the lap, m/s. */
  slowest: number;
}

const wrap = (i: number, n: number) => ((i % n) + n) % n;

export function racingLine(centre: CentreLine, edges: Edges, shape: ClassShape): Line {
  const { count: n, x, z } = centre;
  const { rightX, rightZ, halfWidth, kerbLeft, kerbRight } = edges;
  const offset = new Float64Array(n);
  // A car may put half a kerb under its wheels.
  const limR = new Float64Array(n), limL = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    limR[i] = halfWidth[i] - shape.lineMargin + kerbRight[i] * 0.5;
    limL[i] = halfWidth[i] - shape.lineMargin + kerbLeft[i] * 0.5;
  }
  const px = new Float64Array(n), pz = new Float64Array(n);
  const place = (i: number) => { px[i] = x[i] + offset[i] * rightX[i]; pz[i] = z[i] + offset[i] * rightZ[i]; };
  for (let i = 0; i < n; i++) place(i);
  for (const stride of [16, 10, 6, 4, 2]) {
    for (let pass = 0; pass < 36; pass++) {
      for (let i = 0; i < n; i++) {
        const a = wrap(i - stride, n), b = wrap(i + stride, n);
        const qx = (px[a] + px[b]) / 2, qz = (pz[a] + pz[b]) / 2;
        const want = (qx - x[i]) * rightX[i] + (qz - z[i]) * rightZ[i];
        offset[i] = Math.max(-limL[i], Math.min(limR[i], offset[i] + 0.7 * (want - offset[i])));
        place(i);
      }
    }
  }
  // Curvature of the line from three points four samples apart, then the speed each point allows.
  const speed = new Float64Array(n), ds = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = wrap(i - 2, n), b = wrap(i + 2, n);
    const ax = px[i] - px[a], az = pz[i] - pz[a], bx = px[b] - px[i], bz = pz[b] - pz[i];
    const cx = px[b] - px[a], cz = pz[b] - pz[a];
    const k = Math.abs(2 * (ax * bz - az * bx)) / Math.max(1e-9, Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(cx, cz));
    speed[i] = Math.min(shape.topSpeed, Math.sqrt(shape.lateralGrip / Math.max(k, 1e-6)));
    const c = wrap(i + 1, n);
    ds[i] = Math.hypot(px[c] - px[i], pz[c] - pz[i]);
  }
  // Braking (backwards) and acceleration (forwards), twice round so the start line joins up.
  for (let round = 0; round < 2; round++) {
    for (let k = n - 1; k >= 0; k--) {
      const i = k, next = wrap(i + 1, n);
      speed[i] = Math.min(speed[i], Math.sqrt(speed[next] ** 2 + 2 * shape.braking * ds[i]));
    }
  }
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < n; i++) {
      const prev = wrap(i - 1, n);
      // Acceleration falls off toward top speed.
      const a = shape.acceleration * Math.max(0.15, 1 - speed[prev] / (shape.topSpeed * 1.05));
      speed[i] = Math.min(speed[i], Math.sqrt(speed[prev] ** 2 + 2 * a * ds[prev]));
    }
  }
  let lapTime = 0, slowest = Infinity;
  for (let i = 0; i < n; i++) { lapTime += ds[i] / Math.max(speed[i], 1); slowest = Math.min(slowest, speed[i]); }
  return { offset, speed, lapTime, slowest };
}
