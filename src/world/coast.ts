// Where the sea is on a coast track, shared by the generator (scenery on the beach, boats on the water) and the
// world (the ground falls to the beach and under the water there). The waterline follows the track's +Z silhouette a
// sea wall's width beyond the barriers and swings inland past both ends of the track, so the track stands on a
// headland. The generator turns a coast track so its start straight faces +Z and runs right along the water. The sea is
// everything with z greater than shoreZ(x).
export const SEA_LEVEL = -1.4;
/** The sea under a coast track: the stored level, or the old default for a track stored before it existed. */
export const seaLevelOf = (data: { seaLevel?: number }): number => data.seaLevel ?? SEA_LEVEL;
/** The cliff from the lowest point of a coast track down to the sea, metres. */
export const CLIFF = 4.5;
/** Sand between the waterline and the land behind it, metres. */
export const BEACH = 16;
/** Waterline beyond the outermost barrier on the sea side, metres. */
export const SEA_WALL = 12;

export interface Shore {
  /** z of the waterline at x. */
  shoreZ(x: number): number;
  /** z of the waterline on the -Z side at x: the sea is also everything with z less than northZ(x) (an island). */
  northZ(x: number): number;
  /** How far (x, z) is out into the sea, metres (negative on land). */
  seaward(x: number, z: number): number;
}

/** From the centre line's samples (x, z) and the widest wall. */
export function shoreOf(x: ArrayLike<number>, z: ArrayLike<number>, widestWall: number, seed: number): Shore {
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < x.length; i++) { minX = Math.min(minX, x[i]); maxX = Math.max(maxX, x[i]); }
  // The envelope reaches past the outermost barriers, so the sea swings inland only where no barrier stands.
  const reach = Math.max(30, widestWall + 12);
  minX -= reach; maxX += reach;
  const cell = 8, cols = Math.ceil((maxX - minX) / cell) + 1;
  // The track's +Z envelope: the furthest barrier within `reach` metres of each column.
  const top = new Float64Array(cols).fill(-Infinity);
  for (let i = 0; i < x.length; i++) {
    const c0 = Math.max(0, Math.floor((x[i] - reach - minX) / cell)), c1 = Math.min(cols - 1, Math.ceil((x[i] + reach - minX) / cell));
    for (let c = c0; c <= c1; c++) top[c] = Math.max(top[c], z[i] + widestWall);
  }
  // Smoothed upward only (a max of neighbours, then a mean), so the sea never comes closer than SEA_WALL.
  const lifted = top.map((_, c) => { let m = -Infinity; for (let k = -3; k <= 3; k++) m = Math.max(m, top[Math.max(0, Math.min(cols - 1, c + k))]); return m; });
  const smooth = lifted.map((_, c) => { let a = 0, n = 0; for (let k = -2; k <= 2; k++) { const v = lifted[Math.max(0, Math.min(cols - 1, c + k))]; a += v; n++; } return Math.max(lifted[c], a / n); });
  // The same on the -Z side: the nearest barrier there, smoothed downward.
  const bottom = new Float64Array(cols).fill(Infinity);
  for (let i = 0; i < x.length; i++) {
    const c0 = Math.max(0, Math.floor((x[i] - reach - minX) / cell)), c1 = Math.min(cols - 1, Math.ceil((x[i] + reach - minX) / cell));
    for (let c = c0; c <= c1; c++) bottom[c] = Math.min(bottom[c], z[i] - widestWall);
  }
  const lowered = bottom.map((_, c) => { let m = Infinity; for (let k = -3; k <= 3; k++) m = Math.min(m, bottom[Math.max(0, Math.min(cols - 1, c + k))]); return m; });
  const smoothN = lowered.map((_, c) => { let a = 0, n = 0; for (let k = -2; k <= 2; k++) { a += lowered[Math.max(0, Math.min(cols - 1, c + k))]; n++; } return Math.min(lowered[c], a / n); });
  const phase = (seed % 997) * 0.37;
  const edgeL = smooth[0], edgeR = smooth[cols - 1], edgeNL = smoothN[0], edgeNR = smoothN[cols - 1];
  const along = (px: number, values: Float64Array, left: number, right: number, sign: number) => {
    const u = (px - minX) / cell;
    // Past either end of the track the two waterlines swing toward each other: the track stands on an island.
    if (u <= 0) return left - sign * Math.min(900, -u * cell * 4);
    if (u >= cols - 1) return right - sign * Math.min(900, (u - cols + 1) * cell * 4);
    const c = Math.floor(u), f = u - c;
    return values[c] + (values[c + 1] - values[c]) * f;
  };
  const shoreZ = (px: number) => along(px, smooth, edgeL, edgeR, 1) + SEA_WALL + 2 * Math.sin(px / 37 + phase);
  const northZ = (px: number) => along(px, smoothN, edgeNL, edgeNR, -1) - SEA_WALL - 2 * Math.sin(px / 41 + phase * 1.7);
  return { shoreZ, northZ, seaward: (px, pz) => Math.max(pz - shoreZ(px), northZ(px) - pz) };
}
