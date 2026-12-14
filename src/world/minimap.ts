// minimapOutline (seam: src/seams/track.ts): the centre line in a 0..1 box, y down, about one point per 4 metres.
import type { MinimapOutline, Track } from '../seams/track';

export function minimapOutline(track: Track): MinimapOutline {
  const { count: n, x, z, halfWidth } = track;
  const every = Math.max(1, Math.round(4 / track.step));
  const pad = Math.max(...halfWidth) * 1.5;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < n; i++) { minX = Math.min(minX, x[i]); maxX = Math.max(maxX, x[i]); minZ = Math.min(minZ, z[i]); maxZ = Math.max(maxZ, z[i]); }
  minX -= pad; maxX += pad; minZ -= pad; maxZ += pad;
  const size = Math.max(maxX - minX, maxZ - minZ);
  const toMap = (px: number, pz: number, out = { u: 0, v: 0 }) => {
    out.u = (px - minX) / size;
    out.v = (pz - minZ) / size;
    return out;
  };
  const points: number[] = [];
  for (let i = 0; i < n; i += every) {
    const p = toMap(x[i], z[i]);
    points.push(Math.round(p.u * 10000) / 10000, Math.round(p.v * 10000) / 10000);
  }
  const s = toMap(x[0], z[0]);
  return {
    points,
    aspect: (maxX - minX) / (maxZ - minZ),
    roadWidth: (2 * halfWidth[0]) / size,
    start: { u: s.u, v: s.v, angle: Math.atan2(z[1] - z[0], x[1] - x[0]) },
    toMap,
  };
}
