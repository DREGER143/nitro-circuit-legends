import { PHYSICS_VERSION } from '../seams/board-params.mjs';
import { readDevice, writeDevice } from '../device-storage';
// Ghost (switch `ghost`): a lap kept as where the car was along the track and across it, at even time steps, so it
// fits a challenge card's payload (base64url, at most 256 characters) and replays on any page from the track alone.
// Recording runs per lap of the local player; the best lap on a track is stored on this device. Playback turns the
// samples back into a pose with the track's own centre line (height and heading come from the road).
import type { RacerView } from '../seams/race';
import type { RaceTrack } from './track';

export interface GhostLap {
  physics?: number;
  /** Vehicle index in the course class. The original solo grid always used index zero. */
  variant?: number;
  /** Lap time in seconds. */
  time: number;
  /** Distance along the lap (m) and offset across it (m, + right of travel) at times i * time / (n - 1). */
  s: number[];
  o: number[];
}

/** Samples kept per lap: 62 (s, offset) pairs and a 6 bytes of metadata fit 256 base64url characters. */
const SAMPLES = 62;
const STEP = 0.1;

/** Records the local player's laps; `finish` returns the lap just completed, resampled to `SAMPLES` points. */
export class GhostRecorder {
  private t: number[] = [];
  private s: number[] = [];
  private o: number[] = [];
  private next = 0;
  private lapStart = 0;
  private lap = -1;

  /** Called every simulation step for the player's car. Returns a completed lap when one ends, else null. */
  step(time: number, lap: number, s: number, offset: number, lapLength: number, lastLap: number | null): GhostLap | null {
    let done: GhostLap | null = null;
    if (lap !== this.lap) {
      // A new lap: the previous one is complete if it was a whole lap (from the line to the line).
      if (this.lap >= 1 && lap === this.lap + 1 && lastLap !== null && this.t.length > 4) {
        this.push(time - this.lapStart, lapLength, offset);
        // Judged after its last sample: a lap that filled the recorder is not a ghost.
        if (!this.overlong) done = resample(this.t, this.s, this.o, lastLap, lapLength);
      }
      this.lap = lap;
      this.lapStart = time;
      this.t.length = this.s.length = this.o.length = 0;
      this.overlong = false;
      this.next = time;
    }
    if (lap >= 1 && time >= this.next) {
      this.next = time + STEP;
      this.push(time - this.lapStart, s, offset);
    }
    return done;
  }

  /** Race time at which the player's present lap began (0 before any lap is recorded). */
  lapStartedAt(now: number) {
    return this.lap >= 1 ? this.lapStart : Math.min(0, now);
  }

  private overlong = false;

  private push(t: number, s: number, o: number) {
    // Ten minutes of one lap is the most a recorder keeps (a parked car does not grow it for ever), and a lap that
    // long is not kept as a ghost: its samples would stop short of the line.
    if (this.t.length >= 6000) {
      this.overlong = true;
      return;
    }
    this.t.push(t);
    this.s.push(s);
    this.o.push(o);
  }
}

function resample(t: number[], s: number[], o: number[], time: number, length: number): GhostLap {
  // Distance along the lap must rise: unwrap the line crossing at the start.
  const su = s.map((v, i) => (i < 3 && v > length * 0.5 ? v - length : v));
  const out: GhostLap = { physics: PHYSICS_VERSION, time, s: [], o: [] };
  const midOffsets: number[] = [];
  let j = 0;
  for (let i = 0; i <= 2 * (SAMPLES - 1); i++) {
    const at = (i / (2 * (SAMPLES - 1))) * time;
    while (j < t.length - 2 && t[j + 1] < at) j++;
    const u = Math.max(0, Math.min(1, (at - t[j]) / Math.max(1e-6, t[j + 1] - t[j])));
    const offset = o[j] + (o[j + 1] - o[j]) * u;
    if (i % 2) midOffsets.push(offset);
    else {
      out.s.push(Math.max(0, Math.min(length, su[j] + (su[j + 1] - su[j]) * u)));
      out.o.push(offset);
    }
  }
  // An entire swerve can peak between two saved offsets. Measure playback's Catmull-Rom
  // error at the midpoints and share the correction between their neighbouring knots.
  for (let i = 0; i < midOffsets.length; i++) {
    const before = out.o[Math.max(0, i - 1)], after = out.o[Math.min(SAMPLES - 1, i + 2)];
    midOffsets[i] -= (9 * (out.o[i] + out.o[i + 1]) - before - after) / 16;
  }
  for (let i = 1; i < SAMPLES - 1; i++) {
    out.o[i] += (midOffsets[i - 1] + midOffsets[i]) / 4;
  }
  out.s[0] = 0;
  out.s[SAMPLES - 1] = length;
  return out;
}

// ---- the payload: version, lap time (ms, 3 bytes), sample count, then per sample s (uint16 of the lap) and offset
// (int8, 0.1 m) ------------------------------------------------------------------------------------------------------

export function encodeGhost(lap: GhostLap, lapLength: number): string {
  const n = lap.s.length;
  if (n > SAMPLES) throw new RangeError('A ghost lap holds at most ' + SAMPLES + ' samples');
  const versioned = lap.physics !== undefined;
  const bytes = new Uint8Array(5 + n * 3 + Number(versioned));
  if (versioned) bytes[5 + n * 3] = lap.physics!;
  const ms = Math.max(0, Math.min(0xffffff, Math.round(lap.time * 1000)));
  // Low nibble is the wire version. The high nibble was zero on all 0.11 laps.
  bytes[0] = (versioned ? 2 : 1) | ((lap.variant ?? 0) << 4);
  bytes[1] = ms >> 16;
  bytes[2] = (ms >> 8) & 255;
  bytes[3] = ms & 255;
  bytes[4] = n;
  for (let i = 0; i < n; i++) {
    const s = Math.round((lap.s[i] / lapLength) * 65535);
    const o = Math.max(-127, Math.min(127, Math.round(lap.o[i] * 10)));
    bytes[5 + i * 3] = s >> 8;
    bytes[6 + i * 3] = s & 255;
    bytes[7 + i * 3] = o & 255;
  }
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeGhost(text: string | null | undefined, lapLength: number): GhostLap | null {
  try {
    // A challenge's payload is at most 256 characters; anything longer is not a lap.
    if (typeof text !== 'string' || !text || text.length > 256) return null;
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    const b = Uint8Array.from(bin, c => c.charCodeAt(0));
    if (b.length < 5) return null;
    const n = b[4];
    const format = b[0] & 15;
    if ((format !== 1 && format !== 2) || n < 8 || n > SAMPLES || b.length !== 5 + n * 3 + Number(format === 2)) return null;
    const lap: GhostLap = { variant: b[0] >> 4, time: ((b[1] << 16) | (b[2] << 8) | b[3]) / 1000, s: [], o: [] };
    if (format === 2) lap.physics = b[b.length - 1];
    if (!(lap.time > 5)) return null;
    for (let i = 0; i < n; i++) {
      lap.s.push((((b[5 + i * 3] << 8) | b[6 + i * 3]) / 65535) * lapLength);
      lap.o.push(((b[7 + i * 3] << 24) >> 24) / 10);
    }
    return lap;
  } catch {
    return null;
  }
}

// ---- this device's best lap per track -----------------------------------------------------------------------------

export function loadGhost(key: string, lapLength: number): GhostLap | null {
  return decodeGhost(readDevice('track-racing-ghost:' + key), lapLength);
}

export function saveGhost(key: string, lap: GhostLap, lapLength: number) {
  writeDevice('track-racing-ghost:' + key, encodeGhost(lap, lapLength));
}

// ---- playback -----------------------------------------------------------------------------------------------------

/** When the lap first reached `distance` metres along it, seconds after its line. */
export function ghostTimeAtDistance(lap: GhostLap, distance: number) {
  if (distance <= 0) return 0;
  const step = lap.time / (lap.s.length - 1);
  for (let i = 1; i < lap.s.length; i++) {
    const end = lap.s[i], start = lap.s[i - 1];
    if (end >= distance && end > start) return (i - 1 + (distance - start) / (end - start)) * step;
  }
  return lap.time;
}

/** Moves `view` (a racer view the ghost owns) to where the lap was `t` seconds after its line. */
export function placeGhost(view: RacerView, lap: GhostLap, t: number, track: RaceTrack) {
  const n = lap.s.length, k = Math.max(0, Math.min(n - 1.0001, (t / lap.time) * (n - 1)));
  const i = Math.floor(k), u = k - i;
  const at = (a: number[], j: number) => a[Math.max(0, Math.min(n - 1, j))];
  // Catmull-Rom through the samples: a smooth line through the corners at this sample rate.
  const cr = (a: number[]) => {
    const p0 = at(a, i - 1), p1 = at(a, i), p2 = at(a, i + 1), p3 = at(a, i + 2);
    return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
  };
  const s = cr(lap.s), o = cr(lap.o);
  const p = track.pointAt(((s % track.length) + track.length) % track.length, o);
  const x = p.x, y = p.y, z = p.z, tx = p.tx, tz = p.tz;
  const ds = (at(lap.s, i + 1) - at(lap.s, i)) / (lap.time / (n - 1));
  const dO = (at(lap.o, i + 1) - at(lap.o, i)) / (lap.time / (n - 1));
  // Heading: the road's direction, turned by the drift across it.
  const yaw = Math.atan2(-tx, -tz) - Math.atan2(dO, Math.max(1, ds));
  // Along the road and across it, from the lap itself (not from the frame rate).
  view.vx = tx * ds - tz * dO;
  view.vz = tz * ds + tx * dO;
  view.variant = lap.variant ?? 0;
  view.x = x;
  view.y = y;
  view.z = z;
  view.yaw = yaw;
  view.pitch = view.roll = 0;
  view.progress = (view.lap - 1) * track.length + s;
  view.speed = ds;
  view.lapTime = t;
}
