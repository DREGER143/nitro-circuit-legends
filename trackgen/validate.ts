// Validation of a stored track, run on every generated track before it ships (generate.mjs) and by the survey.
// It decodes the JSON, checks every object is where the race needs it, round-trips the query over the whole road,
// and drives a CPU lap: a simple car (bicycle model, grip limit, steering limit) that follows the racing line by
// pure pursuit through the same query the game uses. It must finish the lap without touching a wall.
import { createTrackQuery } from '../src/world/query';
import { shoreOf } from '../src/world/coast';
import { decodeTrack } from '../src/world/decode';
import { emptyPoint } from '../src/world/query';
import type { Track, TrackData, TrackQuery } from '../src/seams/track';
import { CLASS_SHAPES, LAP_RANGE } from './classes';
import { CREST_RADIUS, crestAndDip, ELEVATION, LANDING, SIGHT_RADIUS, sightZone } from './height';
import { BOX_GAP_SECONDS, BOX_STRAIGHT_BEFORE, lineClock, longestBoxGap } from './furniture';
import { OPENING_LIMIT, openingTime } from './opening';
import { clearSponsors } from '../src/world/sponsors';
import { FIRST_CORNER_MAX } from './plan';

export interface Probe {
  finished: boolean;
  seconds: number;
  /** Closest the probe car came to a wall, metres (car half width included). */
  closestWall: number;
  /** Most it left the road (beyond the edge line, kerbs included), metres. */
  widest: number;
}

export function validateTrack(data: TrackData): string[] {
  const problems: string[] = [];
  let track: Track;
  try { track = decodeTrack(data); } catch (error) { return [(error as Error).message]; }
  const query = createTrackQuery(track);
  const shape = CLASS_SHAPES[data.carClass];
  const [lo, hi] = LAP_RANGE[data.length];
  if (track.lap < lo * shape.scale * 0.9 - 1 || track.lap > hi * shape.scale * 1.1 + 1) problems.push(`lap ${track.lap.toFixed(0)} m outside ${data.length}`);
  if (data.checkpoints[0] !== 0 || data.checkpoints.some((c, i) => i > 0 && c <= data.checkpoints[i - 1])) problems.push('checkpoints must start at 0 and ascend');
  if (data.grid.length !== 8) problems.push('grid needs 8 slots');
  const p = emptyPoint();
  for (const slot of data.grid) {
    query.locate(slot.x, slot.z, undefined, p);
    if (Math.abs(p.offset - slot.offset) > 0.05 || query.ahead(p.distance, slot.distance) > 0.05 && query.ahead(slot.distance, p.distance) > 0.05) problems.push('grid slot does not locate to itself');
    if (Math.abs(p.offset) > p.halfWidth - 1.5) problems.push('grid slot too close to the edge');
    if (data.corners.some(c => query.ahead(c.from, slot.distance) < query.ahead(c.from, c.to))) problems.push('grid slot not on the start straight');
  }
  for (const pad of data.pads) {
    const f = query.pointAt(pad.distance, 0);
    if (Math.abs(pad.offset) + pad.width / 2 > f.halfWidth + 0.01) problems.push('boost pad off the road');
  }
  for (const box of data.boxes) {
    const f = query.pointAt(box.distance, 0);
    if (Math.abs(box.offset) > f.halfWidth - 0.6) problems.push('item box off the road');
  }
  // Round trip: every sample, at the walls and between, locates back to itself with and without a hint.
  for (let i = 0; i < track.count; i += 1) {
    const d = i * track.step + track.step * 0.37;
    const k = (i + 1) % track.count;
    for (const o of [-Math.min(track.wallLeft[i], track.wallLeft[k]) + 0.3, -track.halfWidth[i] * 0.5, 0, track.halfWidth[i] * 0.5, Math.min(track.wallRight[i], track.wallRight[k]) - 0.3]) {
      const f = query.pointAt(d, o);
      query.locate(f.x, f.z, i, p);
      if (Math.abs(p.offset - o) > 1e-3 || Math.abs(p.distance - (d % track.lap)) > 1e-3) { problems.push(`query round trip off at sample ${i} offset ${o.toFixed(1)}`); break; }
      query.locate(f.x, f.z, undefined, p, f.y);
      if (Math.abs(p.offset - o) > 1e-3 || Math.abs(p.distance - (d % track.lap)) > 1e-3) { problems.push(`query search finds another part of the track at sample ${i} offset ${o.toFixed(1)}`); break; }
    }
    if (problems.length > 4) break;
  }
  for (let i = 0; i < track.count; i++) {
    const o = data.line.offset[i];
    if (o < -track.halfWidth[i] - track.kerbLeft[i] || o > track.halfWidth[i] + track.kerbRight[i]) { problems.push('racing line off the road'); break; }
  }
  // Height: grade, crest and dip radius, bank and its easing, a flat start, jumps with a clear landing.
  const n = track.count, step = track.step, s = shape.scale;
  const inRamp = (d: number) => data.ramps.some(r => d >= r.distance - 2 * step && d <= r.distance + r.length + 2 * step);
  const set = ELEVATION[data.elevation ?? 'gentle'];
  const MAX_GRADE = set.grade, MAX_BANK = set.bank;
  const radius = CREST_RADIUS[data.carClass] * set.crest;
  for (let i = 0; i < n; i++) {
    const d = i * step, a = track.y[(i + n - 1) % n], b = track.y[i], c = track.y[(i + 1) % n];
    if (!inRamp(d)) {
      if (Math.abs(c - a) / (2 * step) > MAX_GRADE + 0.005) { problems.push(`grade over ${MAX_GRADE} at ${d.toFixed(0)} m`); break; }
      if (Math.abs(c - 2 * b + a) / (step * step) > 1 / (radius * 0.85)) { problems.push(`crest or dip tighter than ${radius} m at ${d.toFixed(0)} m`); break; }
    }
    if (Math.abs(track.bank[i]) > MAX_BANK + 0.005) { problems.push(`bank over ${Math.round(MAX_BANK * 57.3)} degrees at ${d.toFixed(0)} m`); break; }
    if (Math.abs(track.bank[(i + 1) % n] - track.bank[i]) / step > MAX_BANK / 20 + 0.002) { problems.push(`bank changes faster than over 20 m at ${d.toFixed(0)} m`); break; }
    if ((d >= track.lap - 60 * s || d <= 130 * s) && (Math.abs(b) > 0.01 || Math.abs(track.bank[i]) > 0.001)) { problems.push('start zone not flat'); break; }
  }
  // The opening: the back of the grid clears a wide first corner (a sweeper) within the class's seconds of GO, with
  // nothing on the road before that exit.
  const opening = openingTime({ lap: track.lap, step, speed: data.line.speed, grid: data.grid, corners: data.corners }, data.carClass);
  if (opening.seconds > OPENING_LIMIT[data.carClass] + 0.01) problems.push(`first corner's exit ${opening.seconds.toFixed(2)} s after GO from the back of the grid (limit ${OPENING_LIMIT[data.carClass]} s)`);
  const firstCorner = data.corners.filter(c => c.from > 0 && c.from < track.lap / 2).sort((a, b) => a.from - b.from)[0];
  if (firstCorner && (firstCorner.kind === 'hairpin' || firstCorner.angle > FIRST_CORNER_MAX + 8)) problems.push(`first corner is a ${firstCorner.kind} of ${firstCorner.angle} degrees`);
  if (firstCorner && (data.pads.some(p => p.distance < firstCorner.to || p.distance > track.lap - 50 * s) || data.boxes.some(b => b.distance < firstCorner.to || b.distance > track.lap - 50 * s) || data.ramps.some(q => q.distance < firstCorner.to + 20 * s))) problems.push('a pad, box row or jump before the first corner');
  // Hazards: on the road, clear of the grid and the start, jumps and bridges.
  for (const h of data.hazards ?? []) {
    const at = Math.round(h.distance / step) % n;
    if (Math.max(Math.abs(h.from), Math.abs(h.to)) + h.radius > track.halfWidth[at] + 0.05) { problems.push(`a hazard off the road at ${h.distance.toFixed(0)} m`); break; }
    if (h.distance - h.span < 140 * s || h.distance + h.span > track.lap - 60 * s) { problems.push('a hazard in the start zone'); break; }
    if (data.ramps.some(q => query.ahead(q.distance - 40 * s, h.distance) < q.length + LANDING[data.carClass] * set.landing + 40 * s + h.span)) { problems.push(`a hazard in a jump's run-up or landing at ${h.distance.toFixed(0)} m`); break; }
  }
  // A visible crest and dip on every lap, gentle ones included.
  if ((data.elevation ?? 'gentle') === 'gentle') {
    // Judged on the road without its kickers (a lip beside a crest is not the hill itself).
    const base = Array.from(track.y);
    for (const ramp of data.ramps) {
      const a = Math.round(ramp.distance / step) - 1, b = Math.round((ramp.distance + ramp.length) / step) + 2;
      const ya = base[((a % n) + n) % n], yb = base[((b % n) + n) % n];
      for (let k = a + 1; k < b; k++) base[((k % n) + n) % n] = ya + ((yb - ya) * (k - a)) / (b - a);
    }
    if (!crestAndDip(base, step, 1.5 * s * 0.9, 160 * s)) problems.push('no crest and dip a driver sees');
  }
  // Two sponsor boards a driver reads (the creator's billboard image shows on them).
  if (clearSponsors(track, data.scenery, s).length < 2) problems.push('fewer than two sponsor boards with a clear view');
  // Air on every lap: rolling at least two jumps, wild at least three.
  if (data.ramps.length < set.jumps[0]) problems.push(`${data.ramps.length} jumps on a ${data.elevation} lap (at least ${set.jumps[0]})`);
  // Items keep coming: no run between box rows longer than BOX_GAP_SECONDS on the class's racing line (a game with
  // items switched off writes no boxes at all).
  const boxGap = data.boxes.length ? longestBoxGap(data.boxes.map(b => b.distance), lineClock(data.line.speed, step, track.lap)) : 0;
  if (boxGap > BOX_GAP_SECONDS + 0.2) problems.push(`${boxGap.toFixed(1)} s between item box rows (at most ${BOX_GAP_SECONDS})`);
  // Item box rows stand across a straight, clear of a corner's exit: never in a corner or just after one.
  for (const b of data.boxes) {
    const at = Math.round(b.distance / step) % n;
    let bent = false;
    for (let k = -Math.round(BOX_STRAIGHT_BEFORE * s / step); k <= Math.round(5 * s / step) && !bent; k++) bent = Math.abs(track.curvature[((at + k) % n + n) % n]) > 1 / (60 * shape.radius);
    if (bent) { problems.push(`an item box row in or just after a corner at ${b.distance.toFixed(0)} m`); break; }
  }
  // No brow hides a tight corner: from 60 m before one to its exit, crests stay wider than SIGHT_RADIUS (bridges aside).
  const zone = sightZone(track.curvature, step, shape.radius, s);
  const onBridge = (d: number) => (data.crossings ?? []).some(cr => {
    const from = cr.upper.from - 70 * s, len = ((cr.upper.to - cr.upper.from) % track.lap + track.lap) % track.lap + 140 * s;
    return ((d - from) % track.lap + track.lap) % track.lap <= len;
  });
  for (let i = 0; i < n; i++) {
    const d = i * step;
    if (zone[i] < 1 || inRamp(d) || onBridge(d)) continue;
    // Over three samples each way, so centimetre rounding of the stored heights does not count as a brow.
    const bend = (track.y[(i + 3) % n] - 2 * track.y[i] + track.y[(i + n - 3) % n]) / (9 * step * step);
    if (-bend > 1.15 / (SIGHT_RADIUS * s)) { problems.push(`a brow hides a tight corner at ${d.toFixed(0)} m`); break; }
  }
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < n; i++) { low = Math.min(low, track.y[i]); high = Math.max(high, track.y[i]); }
  if (high - low < set.rise * s * (data.environment === 'coast' ? 0.6 : 1) - 0.05) problems.push(`rise and fall ${(high - low).toFixed(1)} m under ${data.elevation}'s ${set.rise * s} m`);
  for (const ramp of data.ramps) {
    const lip = ramp.distance + ramp.length, end = lip + LANDING[data.carClass] * set.landing;
    if (data.elevation === 'gentle' || !data.elevation) {
      if (data.corners.some(c => query.ahead(ramp.distance - 10, c.to) < end - ramp.distance + 10 && query.ahead(c.from, end) < query.ahead(c.from, c.to) + (end - ramp.distance))) problems.push('a corner inside a jump\'s run-up or landing');
    } else {
      // Rolling and wild land on straights or on bends wider than 90 m (class radius scale): never a real corner.
      const limit = 1.6 / (90 * shape.radius);
      for (let d = ramp.distance - 10; d <= end - step; d += step) if (Math.abs(track.curvature[Math.round(((d % track.lap) + track.lap) % track.lap / step) % n]) > limit) { problems.push('a corner inside a jump\'s run-up or landing'); break; }
    }
    // A side ramp's own reward pad lies beyond it on its side; nothing else in a landing.
    const own = (p: { offset: number }) => ramp.kind === 'side' && Math.sign(p.offset) === Math.sign(((ramp.from ?? 0) + (ramp.to ?? 0)) / 2);
    if (data.pads.some(p => !own(p) && query.ahead(ramp.distance - 5, p.distance) < end - ramp.distance + 5) || data.boxes.some(b => query.ahead(ramp.distance - 5, b.distance) < end - ramp.distance + 5)) problems.push('a pad or box inside a jump\'s landing');
    const top = ramp.kind === 'glide' ? 3 : 2.5;
    if (ramp.height < 0.8 || ramp.height > top || (ramp.kind !== 'step' && Math.atan(ramp.height / ramp.length) > (21 * Math.PI) / 180)) problems.push(`ramp outside 0.8-${top} m or steeper than 20 degrees`);
    if (ramp.kind === 'side') {
      const at = Math.round(ramp.distance / step) % n, hw = track.halfWidth[at];
      if (ramp.from === undefined || ramp.to === undefined || ramp.from >= ramp.to || Math.max(Math.abs(ramp.from), Math.abs(ramp.to)) > hw || ramp.to - ramp.from > hw * 1.2) problems.push('a side ramp not on part of the road');
    }
  }
  if (data.environment === 'coast') {
    let widest = 0;
    for (let i = 0; i < n; i++) widest = Math.max(widest, track.wallLeft[i], track.wallRight[i]);
    const shore = shoreOf(track.x, track.z, widest, data.seed);
    for (let i = 0; i < n && !problems.some(p => p.startsWith('sea')); i++) for (const o of [-track.wallLeft[i] - 5.5, track.wallRight[i] + 5.5]) {
      if (shore.seaward(track.x[i] + o * track.rightX[i], track.z[i] + o * track.rightZ[i]) > -2) problems.push('sea over the verge');
    }
  }
  for (const x of data.crossings ?? []) {
    // Both spans: every point of the deck stands at least the clearance above the road under it.
    const mid = (a: { from: number; to: number }) => (a.from + query.ahead(a.from, a.to) / 2) % track.lap;
    const up = query.pointAt(mid(x.upper), 0), down = query.pointAt(mid(x.lower), 0);
    if (Math.hypot(up.x - x.x, up.z - x.z) > 8 || Math.hypot(down.x - x.x, down.z - x.z) > 8) problems.push('crossing spans do not meet at the crossing');
    if (up.y - down.y < x.clearance - 0.05) problems.push(`bridge only ${(up.y - down.y).toFixed(1)} m above the road under it`);
    for (let d = 0; d <= query.ahead(x.upper.from, x.upper.to); d += step) {
      const f = query.pointAt(x.upper.from + d, 0);
      const under = query.locate(f.x, f.z, undefined, emptyPoint(), f.y - x.clearance);
      if (Math.abs(under.offset) < under.wallLeft + under.wallRight && Math.abs(under.height - f.y) < x.clearance - 0.05 && query.ahead(x.lower.from, under.distance) <= query.ahead(x.lower.from, x.lower.to)) { problems.push('bridge deck too low over the lower road'); break; }
    }
  }
  const probe = probeLap(query, data.carClass);
  if (!probe.finished) problems.push(`CPU lap did not finish (${probe.seconds.toFixed(1)} s)`);
  else if (probe.closestWall < 0) problems.push(`CPU lap touched a wall (${probe.closestWall.toFixed(2)} m)`);
  return problems;
}

/** Drives one lap from pole along the racing line. */
export function probeLap(query: TrackQuery, carClass: TrackData['carClass']): Probe {
  const track = query.track;
  const shape = CLASS_SHAPES[carClass];
  const slot = track.data.grid[0];
  const dt = 1 / 120, wheelbase = 1.6 * shape.scale, halfCar = 0.9 * shape.scale, maxSteer = 0.6;
  let x = slot.x, z = slot.z, yaw = slot.yaw, v = 0, steer = 0, hint: number | undefined;
  const p = emptyPoint(), line = { offset: 0, speed: 0 };
  let travelled = 0, last = -1, closestWall = Infinity, widest = 0;
  const limit = track.lap / (shape.topSpeed * 0.25) + 20;
  for (let t = 0; t < limit; t += dt) {
    query.locate(x, z, hint, p);
    hint = p.index;
    if (last >= 0) {
      let dd = p.distance - last;
      if (dd < -track.lap / 2) dd += track.lap;
      if (dd > track.lap / 2) dd -= track.lap;
      travelled += dd;
    }
    last = p.distance;
    // From pole (behind the line) over the line, then once round.
    if (travelled >= track.lap - slot.distance + track.lap) return { finished: true, seconds: t, closestWall, widest };
    closestWall = Math.min(closestWall, p.wallLeft - halfCar, p.wallRight - halfCar);
    widest = Math.max(widest, Math.abs(p.offset) - p.halfWidth);
    // Pure pursuit on a point of the line ahead.
    const look = Math.max(5 * shape.scale, v * 0.45);
    query.lineAt(p.distance + look, line);
    const target = query.pointAt(p.distance + look, line.offset);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const dx = target.x - x, dz = target.z - z;
    const ld = Math.hypot(dx, dz) || 1;
    // Signed angle from forward to target; + to the right. right = (cos yaw, -sin yaw).
    const side = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / ld, front = (dx * fx + dz * fz) / ld;
    const alpha = Math.atan2(side, front);
    const want = Math.max(-maxSteer, Math.min(maxSteer, Math.atan((2 * wheelbase * Math.sin(alpha)) / ld)));
    steer += Math.max(-3 * dt, Math.min(3 * dt, want - steer));
    // Speed: the line's target, a little under it.
    query.lineAt(p.distance + v * 0.3, line);
    const goal = line.speed * 0.96;
    v += v < goal ? shape.acceleration * Math.max(0.15, 1 - v / (shape.topSpeed * 1.05)) * dt : -Math.min(shape.braking * dt, v - goal);
    if (p.surface === 'rough') v *= 1 - 0.8 * dt;
    // Turn rate from steering, limited by grip.
    let k = Math.tan(steer) / wheelbase;
    const kGrip = shape.lateralGrip * 1.1 / Math.max(v * v, 1);
    if (Math.abs(k) > kGrip) k = Math.sign(k) * kGrip;
    yaw -= k * v * dt; // + steer turns right: yaw grows turning left
    x += -Math.sin(yaw) * v * dt;
    z += -Math.cos(yaw) * v * dt;
  }
  return { finished: false, seconds: limit, closestWall, widest };
}
