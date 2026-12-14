// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/livery-detail.ts.
/**
 * render/vehicles/livery-detail.ts — decals, lettering, plate glyph blocks, panel lines and the shade ramps of the livery painter
 * (stream c-look). Runs after the base layer + greenhouse of livery-paint.ts, per region, in metres (16 px/m).
 */
import { busBody, routeText } from "./car-config";
import { P } from "./parts";
import { eachTextTexel, textWidth, GLYPH_H } from "./livery-font";
import { Cv, FX_CORE, FX_RIM, clamp, isPaint, type Ctx } from "./livery-kit";
import { VEHICLE_LOOK } from "./car-config";
import { hasRearDoors, rearDoorEnd } from "./profile";
import { decorateVariety } from "./livery-variety";

const LK = VEHICLE_LOOK.pixel;

/** Metres from the front end (side regions) → texel column. */
const col = (c: Ctx, m: number) => Math.floor(m * c.tpm);
const row = (c: Ctx, y: number) => Math.floor(y * c.tpm);

/** Darken a PAINT texel (panel line). */
function line(cv: Cv, i: number, j: number, s = LK.line) {
  if (i < 0 || j < 0 || i >= cv.w || j >= cv.h) return;
  const k = j * cv.w + i;
  if (isPaint(cv.part[k])) cv.shade[k] = Math.min(cv.shade[k], s);
}

/** Lettering: `mirror` = the region's texel columns run against the reading direction (right side, front face). */
function text(cv: Cv, str: string, part: number, iCentre: number, jBase: number, mirror: boolean, only?: number) {
  const w = textWidth(str);
  const i0 = Math.round(iCentre - w / 2);
  eachTextTexel(str, (x, y) => {
    const i = mirror ? i0 + w - 1 - x : i0 + x;
    const j = jBase + y;
    if (i < 0 || j < 0 || i >= cv.w || j >= cv.h) return;
    if (only !== undefined && cv.part[j * cv.w + i] !== only) return;
    cv.set(i, j, part, 1, 0);
  });
}

/**
 * c-detail: lettering at `scale` texels per font pixel, centred on column `iCentre` with its baseline row `jBase`. `up` = the glyph's
 * up direction in the region: +1 (side / end regions: rows go up) or -1 (top region, readable from BEHIND the car: glyph up = forward).
 */
function stamp(cv: Cv, str: string, part: number, iCentre: number, jBase: number, scale: number, up: 1 | -1, mirror: boolean, only?: number[]) {
  const w = textWidth(str) * scale;
  const i0 = Math.round(iCentre - w / 2);
  eachTextTexel(str, (x, y) => {
    for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
      const xx = x * scale + sx;
      const i = mirror ? i0 + w - 1 - xx : i0 + xx;
      const j = jBase + up * (y * scale + sy);
      if (i < 0 || j < 0 || i >= cv.w || j >= cv.h) continue;
      if (only && !only.includes(cv.part[j * cv.w + i])) continue;
      cv.set(i, j, part, 1, 0);
    }
  }, cv.key === "top");
}

/** A hollow rectangle of shade lines. */
function outline(cv: Cv, i0: number, i1: number, j0: number, j1: number, s = LK.line) {
  for (let i = i0; i <= i1; i++) { line(cv, i, j0, s); line(cv, i, j1, s); }
  for (let j = j0; j <= j1; j++) { line(cv, i0, j, s); line(cv, i1, j, s); }
}

/** Part-painted rectangle only where the texel currently holds one of `over` (default: paint). */
function fill(cv: Cv, i0: number, i1: number, j0: number, j1: number, part: number, over: number[] | null = null, shade = 1, fx = 0) {
  for (let j = Math.max(0, j0); j < Math.min(cv.h, j1); j++) for (let i = Math.max(0, i0); i < Math.min(cv.w, i1); i++) {
    const p = cv.part[j * cv.w + i];
    if (over ? over.includes(p) : isPaint(p)) cv.set(i, j, part, shade, fx);
  }
}

// ------------------------------------------------------------------ sides
function decorateSide(c: Ctx, cv: Cv) {
  const { B, L, cls, df, tpm } = c;
  const mirror = cv.key === "right";
  const belt = B.beltY;
  const id = cls.recipe === "police" ? "police" : busBody(cls) ? "bus" : cls.look;
  const f0 = L / 2 + df.hingeZ;
  const f1 = f0 + df.length;
  const four = hasRearDoors(cls);
  // the police two-tone keeps its painted span; c-detail: the rear shut line + handle sit on the rear door PANEL's edge
  const f2 = f0 + df.length * 1.9;
  const fRear = rearDoorEnd(cls, c.archR) + L / 2;
  const jSill = row(c, df.sill), jTop = row(c, df.top);
  const noteLen = (m: number) => Math.round(m * tpm);
  if (id === "bus") { decorateBus(c, cv); return; }

  // ---- two-tone liveries first (door lines and lettering sit on top of them)
  if (id === "police") {
    const nEnd = four ? fRear : f2;
    fill(cv, col(c, f0), col(c, nEnd) + 1, row(c, B.floorY + 0.15), jTop + 1, P.Paint2);
    // the navy bonnet wraps over the shoulder: the same colour on the chamfer texels of the flank (the plan-view dominance flips the
    // chamfer faces between the side and top regions). c-detail: only texel rows wholly above the shoulder line (the flank face
    // ends there), so no half-texel navy teeth ride along the curved fender top
    for (let j = 0; j < cv.h; j++) for (let i = 0; i < cv.w; i++) {
      const k = j * cv.w + i;
      const u = cv.U[k], hw = B.halfW(u), yt = B.top(u), cham = Math.max(0.02, Math.min(B.S.shoulder, hw * 0.35, (yt - B.bottom(u)) * 0.3));
      if (cv.F[k] < f0 - 0.02 && cv.F[k] > 0.12 && (j + 0.5) / tpm - 0.5 / tpm > yt - cham && cv.part[k] === P.Paint) cv.part[k] = P.Paint2;
    }
    // white sill stripe under the doors + lettering + door shield
    fill(cv, col(c, f0), col(c, nEnd) + 1, row(c, B.floorY + 0.17), row(c, B.floorY + 0.17) + 1, P.Paint, [P.Paint2]);
    text(cv, cls.words ?? "POLICE", P.Paint, ((f0 + nEnd) / 2) * tpm, row(c, belt - 0.19) - GLYPH_H, mirror, P.Paint2);
    shield(cv, col(c, f0 - 0.36) + (mirror ? 4 : 0), row(c, belt - 0.4), mirror);
  } else if (id === "taxi") {
    const z1 = B.zOf(B.S.cabR * 0.9) + 0.1;
    const fa = f0 - 0.1, fb = z1 + L / 2;
    const j0 = row(c, belt - 0.27);
    for (let j = j0; j < j0 + 4; j++) for (let i = col(c, fa); i < col(c, fb); i++) {
      if (!isPaint(cv.part[j * cv.w + i])) continue;
      cv.set(i, j, (((i >> 1) + (j >> 1)) & 1) === 0 ? P.Paint2 : P.Paint, 1, 0);
    }
    text(cv, cls.words ?? "TAXI", P.Paint2, ((f0 + f1) / 2) * tpm, row(c, df.sill + 0.06), mirror, P.Paint);
  } else if (id === "swat") {
    const fa = L / 2 * (1 - B.S.glassRear) - 0.05;
    fill(cv, col(c, fa), cv.w, row(c, belt - 0.55), row(c, belt - 0.55) + 3, P.Paint2);
    // c-detail: big 2x lettering on the cargo flank above the band (the old 1x text sat under the cladding, invisible)
    stamp(cv, "SWAT", P.Paint2, ((fa + L) / 2) * tpm, row(c, belt) + 2, 2, 1, mirror, [P.Paint]);
    shield(cv, col(c, f0 + 0.1) + (mirror ? 1 : 0), row(c, belt - 0.55), mirror);
  } else if (id === "van") {
    const fa = L / 2 * (1 - B.S.glassRear) - 0.05;
    fill(cv, col(c, fa), cv.w, row(c, belt - 0.58), row(c, belt - 0.58) + 4, P.Paint2);
    fill(cv, col(c, fa), cv.w, row(c, belt - 0.74), row(c, belt - 0.74) + 1, P.Paint2);
  } else if (id === "sports") {
    // side intake behind the door: gloss mouth with slats, and a sill skirt edge
    const fb = Math.min(f1 + 0.5, c.axR - c.archR - 0.03), fa = fb - 0.35;
    for (let j = row(c, 0.28); j < row(c, 0.5); j++) for (let i = col(c, fa); i < col(c, fb); i++) {
      if (!isPaint(cv.part[j * cv.w + i])) continue;
      cv.set(i, j, P.Gloss, 1, 0);
      if (((i - col(c, fa)) & 1) === 1 && j > row(c, 0.28)) cv.set(i, j, P.Silver, 0.55, 0);
    }
  } else if (id === "muscle") {
    fill(cv, col(c, 0.9), cv.w - col(c, 0.9), row(c, B.floorY + 0.1), row(c, B.floorY + 0.1) + 1, P.Chrome, [P.Paint, P.Paint2]);
  }

  if (c.look.chromeSill && id !== "muscle") {
    const j = row(c, belt - .14);
    fill(cv, col(c, f0), col(c, four ? fRear : f1), j, j + 1, P.Chrome);
  }
  if (!cls.doorLettering && cls.words && id !== "police" && id !== "taxi" && id !== "icecream" && id !== "van") {
    text(cv, cls.words, P.Paint2, (f0+f1)*tpm/2, row(c,df.sill+0.11), mirror);
  }
  // ---- door shut lines, handles
  const seams = [f0, f1];
  if (four) seams.push(fRear);
  for (const f of seams) { const i = col(c, f); for (let j = jSill; j <= jTop; j++) line(cv, i, j); }
  const hy = id === "taxi" ? belt - 0.34 : belt - 0.19;
  const handles = [f1 - 0.13];
  if (four) handles.push(fRear - 0.13);
  for (const f of handles) {
    const i = col(c, f);
    const j = row(c, hy);
    for (let k = -1; k <= 1; k++) cv.set(mirror ? i - k : i + k, j, P.Silver, 1.08, 0);
    for (let k = -1; k <= 1; k++) line(cv, mirror ? i - k : i + k, j - 1, 0.74);
  }
  // a fuel flap on the rear quarter of the kerb side
  if (cv.key === "right" && cls.style !== "van" && id !== "swat") {
    const i0 = col(c, L - 0.85), j0 = row(c, belt - 0.42);
    outline(cv, i0, i0 + 3, j0, j0 + 3, 0.72);
  }
  // front / rear side markers: amber indicator under the headlamp, red reflector at the tail
  const look = c.look;
  const hy0 = look.head.y0 ?? c.noseTop - look.head.drop - look.head.h;
  cv.set(0, row(c, hy0) - 2, P.Indicator, 1, FX_CORE);
  cv.set(1, row(c, hy0) - 2, P.Indicator, 1, 0);
  const ty0 = look.tail.y0 ?? c.tailTop - look.tail.drop - look.tail.h;
  cv.set(cv.w - 1, row(c, ty0) - 2, P.Tail, 1, FX_RIM);
  cv.set(cv.w - 2, row(c, ty0) - 2, P.Tail, 1, FX_RIM);
  // racing / pin stripe along the lower door (Stripe = secondary colour when the garage turns stripes on, else the paint)
  if (id !== "taxi" && id !== "police") {
    const j = row(c, belt - 0.46);
    fill(cv, col(c, 0.4), cv.w - col(c, 0.4), j, j + 2, P.Stripe, [P.Paint]);
  }
  void noteLen;
}

/** A 5x6 pixel shield (door badge): silver rim, light inside, dark centre dot. */
function shield(cv: Cv, i: number, j: number, mirror: boolean) {
  const rows = ["01110", "11111", "11011", "11011", "01110", "00100"];
  rows.forEach((r, k) => {
    for (let x = 0; x < 5; x++) {
      if (r[x] === "0") continue;
      const part = r[x] === "1" && k > 0 && x > 0 && x < 4 && k < 4 ? P.Paint : P.Silver;
      cv.set(mirror ? i - x : i + x, j + 5 - k, k === 2 && x === 2 ? P.Trim : part, 1, 0);
    }
  });
}

// ------------------------------------------------------------------ the bus
function decorateBus(c: Ctx, cv: Cv) {
  const { B, L, cls, tpm } = c;
  const mirror = cv.key === "right";
  const belt = B.beltY;
  const jBelt = row(c, belt);
  const jRoof = row(c, cls.height);
  // lower cream band + a pin stripe above it
  fill(cv, 0, cv.w, row(c, 0.45), row(c, 0.95), P.Paint2, [P.Paint]);
  fill(cv, 0, cv.w, row(c, 0.95), row(c, 0.95) + 1, P.Stripe, [P.Paint]);
  // windows: glass between belt frame and roof frame, pillars every 1.6 m, entry doors on the kerb (right) side
  const gy0 = row(c, belt + 0.28), gy1 = row(c, cls.height - 0.34);
  const kerb = cls.openings?.find(d => d.name === "doorBusFront")?.side ?? -1;
  const doorSide = cv.key === (kerb === -1 ? "right" : "left");
  const openings = c.cls.openings?.filter(d => d.side === kerb).map(d => [L/2-d.front,L/2-d.rear]) ?? [[3.05,4.35]];
  for (let j = jBelt; j < jRoof; j++) {
    for (let i = 0; i < cv.w; i++) {
      const k = j * cv.w + i;
      const f = (i + 0.5) / tpm;
      if (f < 0.25 || f > L - 0.25) { if (j >= jBelt) continue; }
      const inDoor = doorSide && openings.find(([start,end]) => f > start && f < end);
      let p: number = P.Paint;
      if (j >= gy0 && j < gy1) {
        const pitch = c.rc.pillarEvery;
        const phase = ((f - 0.55) % pitch + pitch) % pitch;
        if (inDoor) p = Math.abs(f - (inDoor[0]+inDoor[1])/2) < 0.045 ? P.Gloss : P.Glass;
        else p = phase < 0.1 ? P.Gloss : P.Glass;
        if (f < 0.35 || f > L - 0.35) p = P.Gloss;
      } else if (j >= gy0 - 2 && j < gy0 || (j >= gy1 && j < gy1 + 1)) p = P.Gloss;
      cv.part[k] = p;
    }
  }
  // door leaves: gloss lower panels + handrail, below the belt
  if (doorSide) for (const [door0,door1] of openings) {
    for (let j = row(c, 0.4); j < jBelt; j++) for (let i = col(c, door0); i < col(c, door1); i++) {
      cv.set(i, j, P.Gloss, j > row(c, 0.9) && Math.abs((i + 0.5) / tpm - (door0 + door1) / 2) >= 0.045 ? 1.25 : 1, 0);
    }
    for (const f of [door0, door1]) for (let j = row(c, 0.4); j < jRoof - 4; j++) line(cv, col(c, f), j, 0.5);
    // the kerb side: stop request button as a red dot, route number plate
  }
  // route number above the front wheel on the flank, in the roof band
  text(cv, "7", P.Paint2, 1.1 * tpm, row(c, cls.height - 0.3), mirror, P.Paint);
  // skirt line under the band + wheel arch trim already in the base layer; handles on the left side? (none)
  // front / rear flank markers
  cv.set(0, row(c, 0.7), P.Indicator, 1, FX_CORE);
  cv.set(cv.w - 1, row(c, 0.9), P.Tail, 1, FX_RIM);
  void FX_CORE;
}

// ------------------------------------------------------------------ the five regions
function decorateEnd(c: Ctx, cv: Cv, front: boolean) {
  const { B, look, cls, tpm } = c;
  const id = cls.recipe === "police" ? "police" : busBody(cls) ? "bus" : cls.look;
  const hwN = c.hw;
  const topY = front ? c.noseTop : c.tailTop;
  const botY = front ? c.noseBot : c.tailBot;
  const centre = cv.w / 2;
  const ic = (ax: number) => Math.round(centre + ax * tpm); // texel column of x = +ax (symmetric helper below)
  const sym = (ax0: number, ax1: number, j0: number, j1: number, part: number, over: number[] | null = null, shade = 1, fx = 0) => {
    const a = Math.round(ax0 * tpm), b = Math.max(a + 1, Math.round(ax1 * tpm));
    const w = cv.w;
    const half = Math.floor(w / 2);
    for (let j = j0; j < j1; j++) for (let k = a; k < b; k++) {
      for (const i of [half + k, w - 1 - half - k + (w % 2 === 1 ? 0 : 0)]) {
        if (i < 0 || i >= w || j < 0 || j >= cv.h) continue;
        const p = cv.part[j * w + i];
        if (over ? over.includes(p) : isPaint(p)) cv.set(i, j, part, shade, fx);
      }
    }
  };
  void ic; void hwN; void botY;
  if (front) {
    if (look.grille) {
      const gw = look.grille.w * c.hw;
      const gy0 = B.bottom(1) + look.bumperH + 0.03;
      // slats: thin silver rows across the grille opening, 3 texels apart, chrome frame on the muscle car
      for (let j = row(c, gy0); j < row(c, topY - 0.05); j++) {
        if ((j & 1) === 0) sym(0, gw, j, j + 1, P.Silver, [P.Grille], 0.6);
      }
      if (look.grille.slots) {
        for (let j = row(c, gy0); j < row(c, topY); j++)
          if ((j & 1) === 0) sym(0, gw, j, j + 1, P.Paint, [P.Grille, P.Silver]);
      }
      if (look.grille.chrome) {
        const j1 = row(c, topY - 0.05) - 1, j0 = row(c, gy0);
        sym(0, gw, j1, j1 + 1, P.Chrome, [P.Grille]);
        sym(0, gw, j0, j0 + 1, P.Chrome, [P.Grille]);
        sym(gw - 1 / tpm, gw, j0, j1 + 1, P.Chrome, [P.Grille]);
      }
      // badge: a 3x2 chrome emblem in the middle
      const jm = Math.round((row(c, gy0) + row(c, topY - 0.05)) / 2);
      for (let j = jm; j < jm + 2; j++) for (let i = Math.floor(centre) - 1; i <= Math.floor(centre); i++) if (cv.part[j * cv.w + i] === P.Grille || cv.part[j * cv.w + i] === P.Silver) cv.set(i, j, P.Chrome, 1.1, 0);
    }
    // fog lamps in the bumper corners (sports, SUV, SWAT, muscle)
    if (id === "sports" || id === "suv" || id === "swat" || id === "muscle") {
      const j = row(c, B.bottom(1) + 0.07);
      sym(0.6 * c.hw, 0.6 * c.hw + 4 / tpm, j, j + 2, P.Head, [P.Trim, P.Gloss, P.Chrome, P.Grille], 0.8, FX_RIM);
    }
    // bus destination board + windscreen layout
    if (id === "bus") busFront(c, cv);
    // c-detail: service vehicles carry a front plate in the bumper (police, taxi, SWAT, van, bus)
    if (FRONT_PLATE.has(id)) plate(c, cv, row(c, B.bottom(1) + Math.max(0.05, look.bumperH / 2 - 0.12)), [P.Trim, P.Grille, P.Gloss, P.Chrome, P.Silver, ...PAINTS]);
    if (id !== "bus") wipers(c, cv, "front");
    if (id === "sports") {
      // wide lower intake with a splitter slot
      const j = row(c, B.bottom(1) + 0.06);
      sym(0.08 * c.hw, 0.7 * c.hw, j, j + 2, P.Grille, [P.Gloss]);
    }
    if (id === "police" || id === "swat") {
      // push-bar plate on the bumper is a box add-on; the lower bumper gets a reflective strip
    }
  } else {
    // plate: 11x4 texels with 8 glyph blocks, centred above the bumper; a badge above it
    if (look.plate && id !== "bus") plate(c, cv, Math.round(row(c, B.bottom(-1) + look.bumperH + 0.05)));
    if (id === "bus") plate(c, cv, row(c, 0.7));
    // reverse lamp: the inner lens column of the tail lamp pair
    // trunk / door seams
    if (id === "van" || id === "swat") {
      // rear double doors: centre gap + handles + hinge lines
      for (let j = row(c, B.bottom(-1) + look.bumperH + 0.05) + 5; j < row(c, c.H * 0.82); j++) {
        const i = Math.floor(centre);
        if (id === "van") { line(cv, i - 1, j, 0.42); line(cv, i, j, 0.42); continue; } // c-look10: a shut line, not a black slot
        cv.set(i - 1, j, P.Gloss, 1, 0);
        cv.set(i, j, P.Gloss, 1, 0);
      }
      const jh = row(c, c.H * 0.45);
      for (const dx of [-3, 2]) cv.set(Math.floor(centre) + dx, jh, P.Silver, 1.05, 0);
      if (id === "swat") {
        // c-detail: a light secondary band across the rear doors under the windows (the split lettering read as "S  T")
        const jb = row(c, B.bottom(-1) + look.bumperH + 0.05) + 5;
        sym(0.12, c.hw * 0.98, jb, jb + 2, P.Paint2, [P.Paint]);
      } else {
        const jb = row(c, c.H * 0.56);
        sym(0.12, c.hw * 0.98, jb, jb + 3, P.Paint2, [P.Paint]);
      }
    } else if (id !== "bus") {
      const jSeam = row(c, topY - 0.06);
      for (let i = 0; i < cv.w; i++) line(cv, i, jSeam, 0.7);
      // chrome badge above the plate
      const jb = row(c, topY - 0.17);
      for (let i = Math.floor(centre) - 2; i < Math.floor(centre) + 2; i++) if (isPaint(cv.part[jb * cv.w + i])) cv.set(i, jb, P.Chrome, 1, 0);
    } else {
      // engine louvres
      for (let j = row(c, 0.85); j < row(c, 1.3); j += 2) sym(0, 0.9, j, j + 1, P.Grille, [P.Paint, P.Paint2], 0.5);
      // rear window
    }
    if (id === "police" || id === "swat") {
      // reflective strip across the lower rear (a bright texel row)
    }
  }
}

/** c-detail: classes with a front number plate (the service fleet). */
const FRONT_PLATE = new Set(["police", "taxi", "swat", "van", "bus"]);
const PAINTS = [P.Paint, P.Paint2, P.Stripe];

/**
 * c-detail: two parked wiper arms at the foot of the windscreen (1-texel dark lines, rising one texel toward the centre). Painted in
 * the FRONT region and in the TOP region: a steep screen projects on the front face, a raked one on the top, only one ever shows.
 */
function wipers(c: Ctx, cv: Cv, key: "front" | "top") {
  const { B, tpm, L } = c;
  const centre = cv.w / 2;
  const len = Math.round(0.44 * tpm);
  let jFoot = -1;
  if (key === "front") {
    // first row above the belt that holds glass at the centre column
    for (let j = row(c, B.beltY); j < cv.h; j++) if (cv.part[j * cv.w + Math.floor(centre)] === P.Glass) { jFoot = j; break; }
  } else {
    const fBase = L / 2 + B.zOf(B.S.cabF); // top-region rows run from the front
    for (let j = Math.floor(fBase * tpm) + 2; j > Math.floor(fBase * tpm) - 6 && j >= 0; j--) if (cv.part[j * cv.w + Math.floor(centre)] === P.Glass) { jFoot = j; break; }
  }
  if (jFoot < 0) return;
  for (const start of [-0.5, 0.02]) {
    const i0 = Math.round(centre + start * tpm);
    for (let k = 0; k < len; k++) {
      const i = i0 + k, j = jFoot + (key === "front" ? (k >= len - 2 ? 1 : 0) : (k >= len - 2 ? -1 : 0));
      if (i >= 0 && i < cv.w && j >= 0 && j < cv.h && cv.part[j * cv.w + i] === P.Glass) cv.set(i, j, P.Gloss, 1, 0);
    }
  }
}

function plate(c: Ctx, cv: Cv, j0: number, over?: number[]) {
  const w = 11, h = 3;
  const i0 = Math.floor((cv.w - w) / 2);
  if (over) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!over.includes(cv.at(i0 + x, j0 + y))) return;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const glyph = y === 1 && (x === 2 || x === 4 || x === 7 || x === 8);
    cv.set(i0 + x, j0 + y, P.Plate, 1, glyph ? 1 : 0);
  }
  // plate frame: a dark outline under the paint outline pass
  for (let x = -1; x <= w; x++) { line(cv, i0 + x, j0 - 1, 0.55); line(cv, i0 + x, j0 + h, 0.55); }
}

function busFront(c: Ctx, cv: Cv) {
  const { cls, tpm } = c;
  const centre = Math.floor(cv.w / 2);
  const hw = c.hw - 0.14;
  const j0 = row(c, 1.42), j1 = row(c, cls.height - 0.38);
  for (let j = j0; j < j1; j++) for (let i = 0; i < cv.w; i++) {
    const ax = Math.abs(i + 0.5 - cv.w / 2) / tpm;
    if (ax > hw) continue;
    cv.set(i, j, Math.abs(ax) < 0.03 ? P.Gloss : P.Glass, 1, 0);
  }
  // frame lines around the glass
  for (let i = 0; i < cv.w; i++) {
    const ax = Math.abs(i + 0.5 - cv.w / 2) / tpm;
    if (ax > hw + 0.07) continue;
    cv.set(i, j0 - 1, P.Gloss, 1, 0); cv.set(i, j0 - 2, P.Gloss, 1, 0);
  }
  // destination board: amber panel with dark pixel text
  const fullBoard = cls.recipe !== "bus";
  const b1 = row(c, cls.height - 0.08), b0 = b1 - GLYPH_H - 2;
  const board = fullBoard ? P.Gloss : P.Sign;
  for (let j = b0; j < b1; j++) for (let i = 0; i < cv.w; i++) {
    const ax = Math.abs(i + 0.5 - cv.w / 2) / tpm;
    if (ax < 0.78) cv.set(i, j, board, 1, 0);
  }
  const route = routeText(cls);
  if (textWidth(route) <= 24) text(cv, route, fullBoard ? P.Sign : P.Trim, centre, b0 + 1, true, board);
  // wipers: two thin dark lines on the screen
  for (const sx of [-0.45, 0.45]) {
    const i = Math.round(cv.w / 2 + sx * tpm);
    for (let k = 0; k < 8; k++) cv.set(i + (sx < 0 ? k : -k), j0 + 1 + (k >> 2), P.Gloss, 1, 0);
  }
}

// ------------------------------------------------------------------ top
function decorateTop(c: Ctx, cv: Cv) {
  const { B, cls, look, tpm } = c;
  const id = cls.recipe === "police" ? "police" : busBody(cls) ? "bus" : cls.look;
  const S = B.S;
  const centre = cv.w / 2;
  const jOfF = (f: number) => Math.floor(f * tpm); // top region rows run from the front: row = f * tpm
  // seams: bonnet leading edge, cowl, boot
  const hoodLen = (1 - S.cabF) * c.L / 2;
  const halfRow = (i: number) => Math.abs(i + 0.5 - centre) / tpm;
  for (let i = 0; i < cv.w; i++) {
    const ax = halfRow(i);
    if (ax < c.hw * 0.82) { line(cv, i, jOfF(0.32), 0.66); }
    if (S.cabF < 0.95 && ax < B.halfW(S.cabF)) line(cv, i, jOfF(hoodLen + 0.02), 0.62);
  }
  // fender seams along the hood
  for (const sg of [-1, 1]) {
    const i = Math.round(centre + sg * (B.halfW(0.7) - 0.1) * tpm);
    for (let j = jOfF(0.45); j < jOfF(hoodLen); j++) line(cv, i, j, 0.7);
  }
  // boot lid seam
  if (S.cabR > -0.9) {
    const fz = (1 + S.cabR) * 0 + (c.L / 2 + B.zOf(S.cabR));
    for (let i = 0; i < cv.w; i++) if (halfRow(i) < B.halfW(S.cabR) - 0.05) line(cv, i, jOfF(fz + 0.12), 0.66);
  }
  // hood details
  if (id === "sports") {
    for (const sg of [-1, 1]) for (let k = 0; k < 3; k++) {
      const i0 = Math.round(centre + sg * 0.32 * tpm) - 2;
      const j = jOfF(0.9 + k * 0.1);
      for (let i = i0; i < i0 + 5; i++) if (isPaint(cv.part[j * cv.w + i])) cv.set(i, j, P.Grille, 1, 0);
    }
  }
  if (id === "police") {
    // navy bonnet panel (Paint2), rear deck stays white
    for (let j = jOfF(0.14); j < jOfF(hoodLen + 0.1); j++) for (let i = 0; i < cv.w; i++) if (cv.part[j * cv.w + i] === P.Paint) cv.set(i, j, P.Paint2, 1, 0);
    // c-detail: POLICE across the rear deck and a big unit number on the roof behind the light bar, both readable from behind
    const fDeck = c.L / 2 + B.zOf(S.cabR) + 0.12, fTail = c.L - 0.12;
    stamp(cv, "POLICE", P.Paint2, centre, Math.round(((fDeck + fTail) / 2) * tpm) + 2, 1, -1, false, [P.Paint]);
    const fBar = c.L / 2 + (B.zOf(S.roofR) + B.zOf(S.roofF)) / 2 + 0.12, fRoofEnd = c.L / 2 + B.zOf(S.roofR) - 0.06;
    const rows = Math.floor((fRoofEnd - fBar) * tpm);
    const sc = rows >= 11 ? 2 : 1;
    stamp(cv, "12", P.Paint2, centre, Math.floor(fBar * tpm) + Math.floor((rows + 5 * sc) / 2), sc, -1, false, [P.Paint]);
  }
  if (id === "swat") {
    // c-detail: SWAT on the light roof (Paint2) behind the light bar, readable from behind / above
    const fA = c.L / 2 + B.zOf(0.1) + 0.2, fB = c.L - 0.4;
    stamp(cv, "SWAT", P.Paint, centre, Math.round(((fA + fB) / 2) * tpm) + 5, 2, -1, false, [P.Paint2]);
  }
  if (id === "suv") {
    // c-detail: roof rails as atlas detail (the old add-on bars read chunky up close): a 2-texel silver rail with a dark foot line
    // on each roof edge, end caps at both ends
    const x = B.halfW(0) * S.tumble * 0.78;
    const jA = jOfF(c.L / 2 + B.zOf(S.roofF) + 0.08), jB = jOfF(c.L / 2 + B.zOf(S.roofR) - 0.08);
    for (const sg of [-1, 1]) {
      const iIn = Math.round(centre + sg * x * tpm) - (sg < 0 ? 1 : 0);
      for (let j = jA; j <= jB; j++) {
        cv.set(iIn, j, P.Silver, j === jA || j === jB ? 0.8 : 1.12, 0);
        cv.set(iIn + sg, j, P.Silver, 0.82, 0);
        if (isPaint(cv.at(iIn - sg, j))) line(cv, iIn - sg, j, 0.7);
      }
    }
  }
  if (id !== "bus") wipers(c, cv, "top");
  if (id === "taxi") {
    // checker flash on the bonnet edge
    for (let i = 0; i < cv.w; i++) if (halfRow(i) < c.hw * 0.7) { const j = jOfF(0.5); if (isPaint(cv.part[j * cv.w + i])) cv.set(i, j, ((i >> 1) & 1) === 0 ? P.Paint2 : P.Paint, 1, 0); }
  }
  if (id === "swat" || id === "van") {
    // roof vents: two flat hatches on the cargo roof
    for (const f of [c.L * 0.45, c.L * 0.62]) {
      const j = jOfF(f);
      for (let dj = 0; dj < 4; dj++) for (let i = Math.round(centre - 5); i < Math.round(centre + 5); i++) if (isPaint(cv.part[(j + dj) * cv.w + i])) cv.set(i, j + dj, P.Silver, dj === 0 || dj === 3 ? 0.7 : 0.9, 0);
    }
  }
  if (id === "bus") {
    for (const f of [c.L * 0.3, c.L * 0.55, c.L * 0.78]) {
      const j = jOfF(f);
      for (let dj = 0; dj < 6; dj++) for (let i = Math.round(centre - 8); i < Math.round(centre + 8); i++) cv.set(i, j + dj, P.Silver, dj === 0 || dj === 5 ? 0.62 : 0.85, 0);
    }
  }
  void look;
}

// ------------------------------------------------------------------ shading: outlines, highlights, ramps
function finish(c: Ctx, cv: Cv) {
  const { B } = c;
  const w = cv.w, h = cv.h;
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= w || j >= h ? -1 : cv.part[j * w + i]);
  const out = new Float32Array(cv.shade);
  const side = cv.key === "right" || cv.key === "left";
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const p = cv.part[k];
      let s = cv.shade[k];
      const up = cv.key === "top" ? -2 : at(i, j + 1);
      if (isPaint(p)) {
        const nbs = [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)];
        if (nbs.some((q) => q >= 0 && !isPaint(q) && q !== P.Silver && q !== P.Chrome && q !== P.Trim && q !== P.Interior)) s = Math.min(s, LK.line);
        else if (nbs.some((q) => q === P.Trim)) s = Math.min(s, 0.8);
        else if (cv.key !== "top" && up >= 0 && !isPaint(up) && up !== P.Glass) s = Math.max(s, LK.highlight);

      } else if (p === P.Head || p === P.Tail || p === P.Indicator || p === P.Reverse) {
        const fx = cv.fx[k];
        if (fx === FX_CORE) s = 1.16; else if (fx === FX_RIM) s = 0.72; else s = 0.92;
      } else if (p === P.Grille) {
        s = (j & 1) === 0 ? 1 : 0.6;
      }
      out[k] = s;
    }
  }
  cv.shade.set(out);
  void clamp;
}

export function decorate(c: Ctx, cv: Cv) {
  if (cv.key === "right" || cv.key === "left") decorateSide(c, cv);
  else if (cv.key === "top") decorateTop(c, cv);
  else decorateEnd(c, cv, cv.key === "front");
  decorateVariety(c, cv); // c-variety: pickup / roadster / ice-cream van decals
  finish(c, cv);
  void GLYPH_H;
}
