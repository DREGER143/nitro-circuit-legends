import type { Environment } from '../src/seams/ids';
import type { Ramp, Scenery, TrackCrossing } from '../src/seams/track';
import type { CentreLine } from './centre';
import type { Edges } from './edges';
import { clearSponsors, clearView, sightLines } from '../src/world/sponsors';
import { Site, prop, type Prop } from './scenery-site';
import { shoreOf } from '../src/world/coast';
import { overheadExclusions } from './scenery-jumps';
import { bendVista, gridLandmark, landmarks, lapStraights } from './scenery-landmarks';
import { beach, coastalSite } from './scenery-coast';
import { cityTraffic, desertWind, harbourGulls } from './scenery-life';
import { alpineVillage, cableCrossing } from './scenery-alpine';
import { calderaRim, craterFloor } from './scenery-volcano';
import { nightCity } from './scenery-neon';
import { landscape } from './scenery-landscape';
import { pick, type Rng } from './rng';

function stoneBridge(site: Site) {
  const { c, e } = site;
  const gaps = [...lapStraights(c), { start: c.pieces[c.pieces.length - 1].to, length: c.straights[0] }];
  const rope = site.data.items.find(row => site.data.kinds[row[0]].id === 'track-rope-bridge');
  if (rope) {
    const separation = (g: typeof gaps[number]) => {
      const i = site.index(g.start + Math.min(66, g.length / 2));
      return Math.hypot(c.x[i] - rope[1], c.z[i] - rope[2]);
    };
    gaps.sort((a, b) => separation(b) - separation(a));
  }
  for (const g of gaps) for (const footing of [0.8, 0.4]) {
    const height = Math.ceil(10 * site.scale);
    for (let offset = Math.min(76 - height * 0.55, g.length - height * 0.6); offset > height * 0.6; offset -= c.step) {
      const d = (g.start + offset) % c.lap;
      if (Math.min(d, c.lap - d) < height || !site.overheadClear(d, height * 0.55)) continue;
      const i = site.index(g.start + offset), span = e.wallLeft[i] + e.wallRight[i] + 6;
      if (span > 44 || Math.abs(c.curvature[i]) > 0.00001) continue;
      const shift = (e.wallRight[i] - e.wallLeft[i]) / 2;
      const x = c.x[i] + shift * e.rightX[i], z = c.z[i] + shift * e.rightZ[i];
      const w = span / 2, yaw = Math.atan2(e.rightZ[i], -e.rightX[i]);
      // Cover both irregular supports and their talus. The crowns join above the racing surface.
      const feet = [];
      const depthSteps = Math.ceil(0.55 / (0.22 * footing));
      for (const sign of [-1, 1]) for (const out of [0.23, 0.55, 0.87, 1.1]) for (let j = -depthSteps; j <= depthSteps; j++) {
        const across = sign * (w + out * height * footing), along = 0.55 * j * height / depthSteps;
        feet.push({
          x: x + across * e.rightX[i] + along * e.rightZ[i],
          z: z + across * e.rightZ[i] - along * e.rightX[i],
          radius: 0.23 * height * footing,
        });
      }
      const arch = prop('rock-arch', { span, height, footing, seed: 7 }, 0, 20, 2100);
      if (site.add(arch, x, z, yaw, 1, feet, 0)) return;
    }
  }
}

function raceFacilities(site: Site, environment: Environment, scale: number, r: Rng, crossings: readonly TrackCrossing[], shore?: ReturnType<typeof coastalSite>) {
  const desert = environment === 'canyon', coast = environment === 'coast', neon = environment === 'neon';
  const { c } = site;
  const outward = -Math.sign(c.curvature.reduce((acc, k) => acc + k, 0));
  const alpine = environment === 'alpine', volcano = environment === 'volcano', seasonal = alpine || volcano;
  const trim: Prop['params'] = alpine ? { finish: 'snow', roofColor: '#eef6fc' } : volcano ? { finish: 'steel', roofColor: '#48505b' } : {};
  const pitRoof: Prop['params'] = alpine ? { snow: true } : {};
  const accent = alpine ? '#3b6876' : volcano ? '#ba5c32' : coast ? '#18888e' : neon ? '#60749f' : desert ? '#984731' : '#a52d32';
  const compact = coast || seasonal || site.compactFacilities;
  const roadsideScale = Math.sqrt(scale);
  const stand = prop('grandstand', { length: compact ? 35 : 48, rows: compact ? 8 : 12, ...trim, seatColor: accent, forecourt: true, seed: 5 }, compact ? 7.2 : 8.8, 9, compact ? 5700 : 9400, compact ? 18.1 : 24.6);
  const terrace = prop('grandstand', { length: compact ? 22 : 27, rows: compact ? 6 : 8, ...trim, seatColor: seasonal ? accent : coast ? '#dd845c' : neon ? '#80578d' : desert ? '#946641' : '#246b72', forecourt: true, seed: 21 }, 7.2, 7, compact ? 3600 : 5300, compact ? 11.6 : 14.1);
  const pitLength = coast ? 40 : c.straights[0] < 145 ? 46 : 62;
  const pit = prop('pit-building', { length: pitLength, ...pitRoof, accent, apron: true, seed: 13 }, 10.4, 10.2, 4000, pitLength / 2 + 0.6);
  const flag = prop('flag-row', { animate: alpine || coast || environment === 'circuit', colors: alpine ? 'alpine' : volcano ? 'sunset' : coast ? 'coast' : desert ? 'sunset' : 'club', count: 5, seed: 4 }, 0.9, 6, 385, 8.2);
  const tents = ['#bd5340', '#287580', '#d1a33f'].map((color, k) => prop('tent', { width: k ? 8 : 16, color, seed: 4 + k }, 2.7, 4.8, 884, k ? 4.2 : 8.2));
  const tower = prop('camera-tower', {}, 1.9, 6, 664);
  const marshal = prop('marshal-post', {}, 2.4, 3.1, 416);
  const tyre = prop('tyre-stack', { columns: 3, height: 2, band: desert ? '#d9ac77' : '#e6dac8', seed: 11 }, 0.5, 0.65, 720, 1.35);
  // Use the local circuit colours on the sponsor panels as well as on the facilities.
  const fields = desert ? ['#955032', '#866046', '#764d43'] : volcano ? ['#5a4445', '#704537', '#424752']
    : alpine ? ['#37666f', '#91474b', '#4a657a'] : coast ? ['#297e85', '#ae604a', '#396b83']
    : ['#145d70', '#953c43', '#315378'];
  const prints = desert ? ['#e9be7f', '#e3aa78', '#ddab70'] : volcano ? ['#c08b68', '#d4b195', '#bb895f']
    : alpine ? ['#cbdcda', '#dfcdc3', '#a9d0d2'] : coast ? ['#f3cf89', '#f3dfa9', '#88c4bb']
    : ['#edaa4b', '#407584', '#e59d53'];
  const boards = ['stripes', 'roundel', 'split'].map((pattern, i) => prop('billboard', {
    width: 11, height: 3.3, pattern, colorA: fields[i], colorB: prints[i],
  }, 0.65, 5, 250, 5.55));
  const campers = ['#3f8c89', '#bd633d'].map((color, k) => prop('camp', { color, seed: k + 1 }, 3.7, 3.7, 1020));
  function sideProp(p: Prop, d: number, side: number, back: number, size = 1, lookBack = 0) {
    const { x, z, yaw } = site.frame(d, side, back * roadsideScale);
    // A long level apron beside the underpass can disappear into the deck embankment.
    if (p.id === 'track-grandstand' || p.id === 'track-pit-building') {
      const footprint = size * roadsideScale * Math.hypot(p.halfLength, p.radius);
      if (crossings.some(q => {
        const span = (q.lower.to - q.lower.from + c.lap) % c.lap;
        return Math.hypot(x - q.x, z - q.z) < span / 2 + footprint + 18 * scale;
      })) return false;
    }
    const t = site.index(d - lookBack);
    const facing = lookBack ? Math.atan2(c.x[t] - x, c.z[t] - z) : yaw;
    if (shore) {
      const length = size * roadsideScale * p.halfLength, depth = size * roadsideScale * p.radius;
      for (const u of [-length,0,length]) {
        if (!shore.inland(x + u * Math.cos(facing), z - u * Math.sin(facing), depth)) return false;
      }
    }
    return site.add(p, x, z, facing, size * roadsideScale, undefined, 0);
  }
  const start = c.startStraightEnd - c.straights[0], middle = Math.max(start / 2, -22 * scale);
  function paddock(p: Prop, side: number, back: number) {
    const offsets = [0, -7, 7, -15, 15, -23, -32, -45, -60, -80, -100];
    for (const extra of [0, 2, 5, 10, 18, 28, 39, 54, 72]) for (const size of [1, 0.94, 0.8]) {
      for (const shift of offsets) {
        const d = middle + shift * roadsideScale, half = p.halfLength * size * roadsideScale;
        if (d - half < start || d + half > 0) continue;
        if (sideProp(p, d, side, back + extra, size)) return true;
      }
    }
    return false;
  }
  const standSide = coast ? -Math.sign(site.e.rightZ[0]) : outward;
  const pitSide = coast ? standSide : -outward;
  if (!paddock(stand, standSide, 11) && seasonal) paddock(stand, -standSide, 20);
  if (!paddock(pit, pitSide, 13)) {
    const smallPit = prop('pit-building', { length: 40, ...pitRoof, accent, seed: 13 }, 4.3, 10.2, 3000, 20.6);
    if (!paddock(smallPit, pitSide, 7) && !coast) paddock(smallPit, -pitSide, 18);
  }
  if (!compact && middle - (61 + stand.halfLength) * roadsideScale >= start) sideProp(stand, middle - 61 * roadsideScale, outward, 14, 1);
  if (desert) stoneBridge(site);
  const ranked = [...c.pieces].sort((a, b) => {
    const weight = (p: typeof a) => (p.kind === 'hairpin' || p.kind === 'carousel' ? 500 : 0) + p.angle;
    return weight(b) - weight(a);
  });
  cornerStand: for (const p of ranked) for (const delta of [0, -9, 9, -18, 18]) for (const back of [11, 17, 25, 36]) {
    const d = p.apex + delta, side = -Math.sign(c.curvature[site.index(d)] || p.dir);
    if (sideProp(terrace, d, side, back)) break cornerStand;
  }
  for (const side of [outward, -outward]) for (const dir of [-1, 1]) {
    flags: for (const along of [0, 6, -5, 12]) for (const back of [6, 12, 21, 32]) {
      const d = middle + dir * ((side === outward ? 39 : 46) * roadsideScale + along);
      if (d - flag.halfLength * roadsideScale >= start && d + flag.halfLength * roadsideScale <= 0 &&
        sideProp(flag, d, side, back)) break flags;
    }
    if (!desert && !neon && !seasonal) for (let k = 0; k < 3; k++) {
      const tent = tents[(k + (dir > 0 ? 1 : 0)) % 3], d = middle + dir * (21 + 16 * k) * roadsideScale;
      const back = 23 + r() * 4;
      if (d - tent.halfLength * roadsideScale < start || d + tent.halfLength * roadsideScale > 0) continue;
      for (const extra of [0, 6, 13, 23]) if (sideProp(tent, d, side, back + extra)) break;
    }
  }
  // Give the tightest turns an official looking up the braking approach.
  const corners = c.pieces.filter(p => p.kind !== 'kink').sort((a, b) => a.radius - b.radius || b.angle - a.angle);
  for (const p of corners.slice(0, Math.max(3, Math.round(c.lap / 200)))) {
    const side = -Math.sign(c.curvature[site.index(p.apex)] || p.dir);
    post: for (const back of [5, 9, 15, 24]) for (const delta of [0, -5, 6, -11, 13]) {
      const d = p.apex + delta * roadsideScale;
      if (sideProp(marshal, d, side, back, 1, 19 * scale)) break post;
      if (coast && sideProp(marshal, d, -side, back + 28, 1, 19 * scale)) break post;
    }
  }
  // A sponsor belongs within a straight, with its printed face visible on approach.
  const straights = [...lapStraights(c), { start, length: c.straights[0] }];
  for (const [i, gap] of straights.entries()) {
    if (neon) break; // The night city supplies its own animated screens.
    if (gap.length < 46 * scale) continue;
    const side = i % 2 ? outward : -outward;
    boardSite: for (const f of [0.68, 0.47, 0.8]) for (const back of [8, 14, 22]) for (const sign of [side, -side]) {
      if (sideProp(boards[i % boards.length], gap.start + f * gap.length, sign, back, 0.93, 31 * scale)) break boardSite;
    }
  }
  // Two of them must read clearly; the furniture placed after keeps out of their sight lines.
  sponsorBoards(site, scale);
  if (coast || neon || seasonal) return;
  for (const [k, p] of ranked.entries()) {
    const inside = Math.sign(c.curvature[site.index(p.apex)] || p.dir);
    tyreSite: for (const delta of [0, -3, 3, -6, 6]) for (const back of [2.8, 3.8, 5, 7, 9]) {
      if (sideProp(tyre, p.apex + delta, inside, back)) break tyreSite;
    }
    if (k < 2 && !desert) for (const back of [6, 14, 20, 33, 44, 55]) if (sideProp(tower, p.apex + 18, -inside, back)) break;
    if (desert && k < 3) for (const delta of [-6, 5]) sideProp(pick(r, campers), p.apex + delta, -inside, 12 + 12 * r(), 1 + 0.15 * r());
  }
  if (desert) {
    // The reverse hairpin can climb above the rest of the canyon. A pair of eroded
    // needles on the outer rim silhouettes the exit when the valley floor drops away.
    const stack = prop('rock-spire', { height: 32, seed: 24 }, 11.2, 33, 516);
    for (const bend of c.pieces.filter(p => p.kind === 'hairpin' && p.dir === outward)) {
      const entrance = bend.from + 0.31 * (bend.to - bend.from);
      bendVista(site, stack, entrance, -bend.dir * 0.22, 1.25);
      bendVista(site, stack, entrance, -bend.dir * 0.53, 0.86);
    }
    return;
  }
  // Spectators can see both apexes of a double from the outside bank. Put a
  // standing-room terrace beyond the first crest, facing back into the approach.
  const bleachers = prop('grandstand', { length: 21, rows: 6, seatColor: '#cc803a', roofColor: '#d49a51', seed: 12 }, 6, 8, 3300, 11.3);
  for (const bend of c.pieces.filter(p => p.kind === 'double' && p.to - p.from > 85)) {
    terraceSite: for (const fraction of [0.51, 0.62, 0.38]) for (const back of [12, 19, 28, 44]) {
      const station = bend.from + fraction * (bend.to - bend.from);
      if (sideProp(bleachers, station, -bend.dir, back, 1, 21)) {
        sideProp(flag, station + 21 * roadsideScale, -bend.dir, back + 1);
        break terraceSite;
      }
    }
  }
  const lamp = prop('flag-row', { fixture: 'floodlight' }, 1.45, 9.4, 56);
  // The concrete grid walls transition to armco here. Set the impact stacks
  // parallel to the rail, beyond its outside face and clear of the pit apron.
  for (const end of [-62 * scale, 42 * scale]) for (const side of [outward, -outward]) {
    for (const back of [1.9, 2.8, 4]) if (sideProp(tyre, end, side, back)) break;
  }
  const longStraight = c.pieces.slice(1).map((p, i) => ({ from: c.pieces[i].to, length: p.from - c.pieces[i].to }))
    .filter(g => g.length >= 125).sort((a, b) => b.length - a.length)[0];
  if (longStraight) {
    const bank = prop('grandstand', { length: 18, rows: 6, seatColor: '#386e66', forecourt: true, seed: 33 }, 6.5, 6, 2800, 9.6);
    standSite: for (const fraction of [0.66, 0.4, 0.82, 0.2]) for (const side of [outward, -outward]) {
      if (sideProp(bank, longStraight.from + longStraight.length * fraction, side, 10)) break standSite;
    }
  }
  // Work only between corner pieces. Include the start straight across the lap seam.
  for (const [i, next] of c.pieces.entries()) {
    const from = i ? c.pieces[i - 1].to : start, length = next.from - from;
    if (length < 66) continue;
    const intervals = Math.max(1, Math.round((length - 28) / 39));
    for (let j = 0; j < intervals; j++) {
      const d = from + 14 + (j + 0.5) * (length - 28) / intervals;
      const side = (i + j) % 2 ? outward : -outward;
      const furniture = [lamp, flag, lamp, lamp][(i + j) % 4];
      for (const back of [4.8, 8, 13]) if (sideProp(furniture, d + 9, -side, back)) break;
    }
  }
}

/** At least two sponsor boards a lap that a driver reads: boards on straights facing the approach, with nothing
 *  between them and the road over the 60 m before (src/world/sponsors.ts); their sight lines are kept free of the
 *  props placed after them. The creator's billboard image goes on these. */
function sponsorBoards(site: Site, scale: number) {
  const { c } = site, roadside = Math.sqrt(scale);
  const board = prop('billboard', { width: 11, height: 3.3, pattern: 'split', colorA: '#1d3f7a', colorB: '#f2c531' }, 0.65, 5, 250, 5.55);
  const keep = (row: readonly number[]) => {
    for (const [ax, az, bx, bz] of sightLines(c, row, scale)) site.reserveSight(ax, az, bx, bz, 2.6 * roadside);
  };
  let clear = clearSponsors(c, site.data, scale);
  if (clear.length < 2) {
    // Middles of the longer straights first, then the rest; either side, a few setbacks; facing the approach.
    const gaps = c.pieces.slice().sort((a, b) => a.from - b.from).map((p, i, all) => {
      const next = all[(i + 1) % all.length], length = ((next.from - p.to) % c.lap + c.lap) % c.lap;
      return { start: p.to, length };
    }).filter(g => g.length > 40 * scale).sort((a, b) => b.length - a.length);
    const stations = gaps.flatMap(g => [0.55, 0.35, 0.75, 0.2, 0.85].map(f => g.start + f * g.length));
    // A twisty lap with no long straight: anywhere round it, a board on the outside of a bend reads too.
    for (let d = 0; d < c.lap; d += 12 * scale) stations.push(d);
    place: for (const d of stations) for (const back of [7, 11, 16, 23]) for (const side of [1, -1]) {
      if (clear.length >= 2) break place;
      const { x, z } = site.frame(d, side, back * roadside);
      const t = site.index(d - 31 * scale), yaw = Math.atan2(c.x[t] - x, c.z[t] - z);
      if (!site.add(board, x, z, yaw, 0.93 * roadside)) continue;
      const added = site.data.items[site.data.items.length - 1];
      if (clearView(c, site.data, added, scale)) clear = clearSponsors(c, site.data, scale);
      else site.undoLast();
    }
  }
  for (const [i, row] of clear.entries()) { keep(row); if (i < 2) site.protect(row); }
}

export function placeScenery(c: CentreLine, e: Edges, environment: Environment, scale: number, r: Rng, seed: number, ramps: readonly Ramp[] = [], crossings: readonly TrackCrossing[] = []): Scenery {
  const desert = environment === 'canyon';
  const overhead = [{ from: 0, to: c.pieces[0].to }, ...overheadExclusions(scale, ramps, crossings)];
  const site = new Site(c, e, scale, desert, overhead, environment === 'alpine' || environment === 'volcano');
  const shore = environment === 'coast' ? coastalSite(site, shoreOf(c.x, c.z, Math.max(...e.wallLeft, ...e.wallRight), seed)) : undefined;
  const landmarkX = gridLandmark(site, environment, shore);
  if (environment === 'alpine') cableCrossing(site);
  else if (environment === 'volcano') calderaRim(site);
  else landmarks(site, environment);
  raceFacilities(site, environment, scale, r, crossings, shore);
  if (shore) {
    beach(site, shore, r, crossings, landmarkX ?? c.x[0]);
    harbourGulls(site, shore);
  } else if (environment === 'alpine') {
    alpineVillage(site, r);
  } else if (environment === 'volcano') {
    craterFloor(site, r);
  } else if (environment === 'neon') {
    nightCity(site, r);
    cityTraffic(site);
  } else {
    if (desert) desertWind(site);
    landscape(site, desert, r);
  }
  return site.finish();
}
