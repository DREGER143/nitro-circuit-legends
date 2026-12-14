// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/livery-variety.ts.
/**
 * render/vehicles/livery-variety.ts — the class decals of the wave-4 street classes (stream c-variety), painted in metres at 16 px/m
 * after the base layer + greenhouse and before the shading pass (livery-detail.ts `decorate`):
 *   pickup    black ribbed bed liner, a tailgate seam + handle, chrome rail strip;
 *   roadster  side gills behind the front wheels;
 *   icecream  cream upper body with a scalloped "drip" edge over the pastel, a pixel cone icon on both flanks and the rear doors,
 *             the serving hatch (glass, counter, striped awning) on the kerb (right) side, a menu board on the street side.
 * Pure function of the class (deterministic): tests/c-variety.test.ts rebuilds the atlas twice and compares.
 */
import { P } from "./parts";
import { Cv, isPaint, type Ctx } from "./livery-kit";
import { RECIPES, bedRail } from "./recipes";
import { decorateClass } from "./livery-class";

const col = (c: Ctx, m: number) => Math.floor(m * c.tpm);
const row = (c: Ctx, y: number) => Math.floor(y * c.tpm);

/** Pixel ice-cream cone: rows top → bottom ('s' scoop, 'w' scoop highlight, 'c' cone, 'k' cherry). Mirrored nowhere: symmetric. */
const CONE = [
  "...kk...",
  "..ssss..",
  ".swsssss",
  "swssssss",
  "ssssssss",
  ".ssssss.",
  ".cccccc.",
  "..cccc..",
  "..cccc..",
  "...cc...",
  "...cc...",
];

function cone(cv: Cv, i0: number, jTop: number, scale = 1) {
  CONE.forEach((r, k) => {
    for (let x = 0; x < r.length; x++) {
      const ch = r[x];
      if (ch === ".") continue;
      const part = ch === "c" ? P.Sign : ch === "k" ? P.Tail : P.Paint2;
      const shade = ch === "w" ? 1.18 : ch === "c" && ((x + k) & 1) === 1 ? 0.78 : 1;
      for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) cv.set(i0 + x * scale + sx, jTop - k * scale - sy, part, shade, 0);
    }
  });
}

function sideIceCream(c: Ctx, cv: Cv) {
  const { B, L, cls, tpm } = c;
  const right = cv.key === "right";
  const belt = B.beltY;
  const fCargo = (L / 2) * (1 - B.S.glassRear); // cargo box starts here (m from the front)
  // two-tone: cream upper body from just above the belt to the roof, with a scalloped drip edge (a bump every 6 texels)
  const jEdge = row(c, belt + 0.06);
  for (let i = 0; i < cv.w; i++) {
    const ph = i % 6;
    const dd = ph === 2 ? 2 : ph === 1 || ph === 3 ? 1 : 0;
    for (let j = jEdge - dd; j < cv.h; j++) {
      const k = j * cv.w + i;
      if (cv.part[k] === P.Paint) cv.part[k] = P.Paint2;
    }
  }
  // pixel cone on the lower cargo panel, between the axles
  const fIcon = (fCargo + c.axR - c.archR) / 2;
  cone(cv, col(c, fIcon) - 4, row(c, belt - 0.12), 1);
  if (right) {
    // serving hatch: glass with a gloss frame, a silver counter under it, a striped awning band over it
    const f0 = fCargo + 0.35, f1 = Math.min(L - 0.7, f0 + 1.5);
    const y0 = belt + 0.32, y1 = Math.min(cls.height - 0.38, y0 + 0.62);
    const i0 = col(c, f0), i1 = col(c, f1), j0 = row(c, y0), j1 = row(c, y1);
    cv.rect(i0 - 1, i1 + 1, j0 - 1, j1 + 1, P.Gloss);
    cv.rect(i0, i1, j0, j1, P.Glass);
    for (let j = j0; j < j1; j++) cv.set(Math.round((i0 + i1) / 2), j, P.Gloss); // sliding pane split
    cv.rect(i0 - 2, i1 + 2, j0 - 3, j0 - 1, P.Silver, 1.05);
    cv.rect(i0 - 2, i1 + 2, j0 - 4, j0 - 3, P.Silver, 0.7);
    // awning: alternating paint / cream stripes 3 texels wide, scalloped bottom
    const ja = j1 + 1, jb = Math.min(cv.h - 1, j1 + 5);
    for (let i = i0 - 3; i < i1 + 3; i++) {
      const stripe = Math.floor((i - i0 + 3) / 3) % 2 === 0 ? P.Paint : P.Paint2;
      for (let j = ja - ((i - i0 + 3) % 3 === 1 ? 1 : 0); j < jb; j++) cv.set(i, j, stripe, j === jb - 1 ? 1.12 : 1, 0);
    }
  } else {
    // menu board: a dark panel with rows of coloured flavour dots
    const f0 = fCargo + 0.4, f1 = f0 + 1.1;
    const y0 = belt + 0.38, y1 = y0 + 0.5;
    const i0 = col(c, f0), i1 = col(c, f1), j0 = row(c, y0), j1 = row(c, y1);
    cv.rect(i0 - 1, i1 + 1, j0 - 1, j1 + 1, P.Silver, 0.8);
    cv.rect(i0, i1, j0, j1, P.Gloss);
    const dots = [P.Paint2, P.Sign, P.Tail, P.Indicator, P.Paint];
    let n = 0;
    for (let j = j1 - 2; j > j0; j -= 3) for (let i = i0 + 2; i < i1 - 1; i += 4) { cv.set(i, j, dots[n++ % dots.length], 1.1, 0); cv.set(i + 1, j, P.Silver, 0.9, 0); }
  }
  void tpm;
}

function rearIceCream(c: Ctx, cv: Cv) {
  const { B } = c;
  // cream upper half of the rear doors (same drip edge) + a cone on the street-side door
  const jEdge = row(c, B.beltY + 0.06);
  for (let i = 0; i < cv.w; i++) {
    const dd = i % 6 === 2 ? 2 : i % 6 === 1 || i % 6 === 3 ? 1 : 0;
    for (let j = jEdge - dd; j < cv.h; j++) { const k = j * cv.w + i; if (cv.part[k] === P.Paint) cv.part[k] = P.Paint2; }
  }
  cone(cv, Math.floor(cv.w / 2) + 4, row(c, B.beltY - 0.08), 1);
}

function topPickup(c: Ctx, cv: Cv) {
  const { B, L, cls, tpm } = c;
  const wall = RECIPES[cls.recipe].bed!.wall;
  const fBed = L / 2 + B.zOf(B.S.cabR) + 0.02;
  const centre = cv.w / 2;
  for (let j = col(c, fBed); j < cv.h; j++) for (let i = 0; i < cv.w; i++) {
    const ax = Math.abs(i + 0.5 - centre) / tpm;
    if (ax > B.halfW(cv.U[j * cv.w + i]) - wall + 0.01) continue;
    // ribbed liner: a lighter rib every 4 texels across the bed
    const rib = ((i + 1) & 3) === 0;
    cv.set(i, j, P.Trim, rib ? 1.5 : 1, 0);
  }
}

function rearPickup(c: Ctx, cv: Cv) {
  const { B } = c;
  const rail = bedRail(B);
  const centre = Math.floor(cv.w / 2);
  // tailgate: seam just above the bed floor, a chrome handle under the rail
  const jf = row(c, c.tailTop + 0.02);
  for (let i = 0; i < cv.w; i++) if (isPaint(cv.part[jf * cv.w + i])) cv.shade[jf * cv.w + i] = 0.6;
  const jh = row(c, rail - 0.12);
  for (let i = centre - 3; i < centre + 3; i++) cv.set(i, jh, P.Chrome, i === centre - 3 || i === centre + 2 ? 0.8 : 1.1, 0);
  for (let i = centre - 3; i < centre + 3; i++) cv.set(i, jh - 1, P.Gloss, 1, 0);
}

function sidePickup(c: Ctx, cv: Cv) {
  const { B, L } = c;
  // the bed's flank: a seam where the bed meets the cab, two stake-pocket notches under the rail
  const fBed = L / 2 + B.zOf(B.S.cabR) + 0.04;
  const rail = bedRail(B);
  const iB = col(c, fBed);
  for (let j = row(c, B.S.deck * c.H - 0.3); j < row(c, rail); j++) { const k = j * cv.w + iB; if (k >= 0 && k < cv.part.length && isPaint(cv.part[k])) cv.shade[k] = 0.6; }
  const jp = row(c, rail - 0.06);
  for (const f of [fBed + 0.3, L - 0.35]) { const i = col(c, f); cv.set(i, jp, P.Gloss, 1, 0); cv.set(i + 1, jp, P.Gloss, 1, 0); }
}

function sideRoadster(c: Ctx, cv: Cv) {
  const { B, df, L } = c;
  // three gills behind the front wheel
  const fg = c.axF + c.archR + 0.12;
  for (let k = 0; k < 3; k++) for (let j = row(c, B.beltY - 0.36); j < row(c, B.beltY - 0.18); j++) {
    const i = col(c, fg) + k * 2;
    if (isPaint(cv.part[j * cv.w + i])) cv.set(i, j, P.Gloss, 1, 0);
  }
  void df;
}

/** Class decals of the c-variety classes (no-op for every other class). */
export function decorateVariety(c: Ctx, cv: Cv) {
  decorateClass(c, cv); // c-look10: sedan / compact / SUV / van / bus personality decals
  const id = c.cls.look;
  const side = cv.key === "right" || cv.key === "left";
  if (id === "icecream") {
    if (side) sideIceCream(c, cv);
    else if (cv.key === "rear") rearIceCream(c, cv);
  } else if (id === "pickup") {
    if (cv.key === "top") topPickup(c, cv);
    else if (cv.key === "rear") rearPickup(c, cv);
    else if (side) sidePickup(c, cv);
  } else if (id === "roadster") {
    if (side) sideRoadster(c, cv);
  }
}
