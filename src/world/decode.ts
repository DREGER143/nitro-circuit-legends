// decodeTrack: checks a stored track and builds the arrays the query and the meshes read (seam: src/seams/track.ts).
import { ENVIRONMENTS } from '../seams/ids';
import { TRACK_FORMAT, type Track, type TrackData } from '../seams/track';

function column(data: TrackData, name: keyof TrackData['centre'], count: number): Float64Array {
  const values = data.centre[name];
  if (!Array.isArray(values) || values.length !== count) throw new Error(`Track centre.${name} must have ${count} numbers`);
  const out = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const v = values[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`Track centre.${name}[${i}] is not a number`);
    out[i] = v;
  }
  return out;
}

export function decodeTrack(json: unknown): Track {
  const data = json as TrackData;
  if (!data || typeof data !== 'object' || data.format !== TRACK_FORMAT) throw new Error(`Track format must be ${TRACK_FORMAT}`);
  if (!ENVIRONMENTS.includes(data.environment)) throw new Error(`Unknown environment ${String(data.environment)}`);
  const count = data.centre?.x?.length ?? 0;
  if (count < 32) throw new Error('Track centre line needs at least 32 samples');
  const step = data.step;
  if (!(step > 0.5 && step < 10)) throw new Error('Track step must be between 0.5 and 10 metres');
  const lap = count * step;
  const x = column(data, 'x', count), z = column(data, 'z', count), y = column(data, 'y', count);
  const bank = column(data, 'bank', count), halfWidth = column(data, 'halfWidth', count);
  const wallLeft = column(data, 'wallLeft', count), wallRight = column(data, 'wallRight', count);
  const rightX = new Float64Array(count), rightZ = new Float64Array(count), curvature = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = (i + count - 1) % count, b = (i + 1) % count;
    // Mitre of the two segments: the normalised sum of their unit directions.
    let ax = x[i] - x[a], az = z[i] - z[a];
    let bx = x[b] - x[i], bz = z[b] - z[i];
    const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1;
    ax /= la; az /= la; bx /= lb; bz /= lb;
    const tx = ax + bx, tz = az + bz, lt = Math.hypot(tx, tz) || 1;
    rightX[i] = -tz / lt;
    rightZ[i] = tx / lt;
    // Turning right (clockwise from above) is + : the cross product of the two directions, over the mean length.
    curvature[i] = (2 * (ax * bz - az * bx)) / (la + lb);
    if (halfWidth[i] <= 1 || wallLeft[i] < halfWidth[i] || wallRight[i] < halfWidth[i]) throw new Error(`Track walls inside the road at sample ${i}`);
  }
  const kerbLeft = new Float64Array(count), kerbRight = new Float64Array(count);
  for (const span of data.kerbs ?? []) {
    const target = span.side < 0 ? kerbLeft : kerbRight;
    const from = Math.round(span.from / step), to = Math.round(span.to / step);
    const len = (((to - from) % count) + count) % count;
    for (let k = 0; k < len; k++) target[(from + k) % count] = span.width;
  }
  return { data, count, step, lap, x, z, y, bank, halfWidth, wallLeft, wallRight, rightX, rightZ, curvature, kerbLeft, kerbRight };
}
