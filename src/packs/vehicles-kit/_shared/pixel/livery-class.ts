// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/livery-class.ts.
/**
 * render/vehicles/livery-class.ts — class personality decals of the beauty pass (stream c-look10), painted in metres at 16 px/m after the
 * base layer and the generic detail of livery-detail.ts, before the shading pass:
 *   sedan    chrome window sill line along the doors, a character line along the flank; sedan / taxi / police: a tail light bar across the trunk;
 *   compact  rear wiper;
 *   suv      rear wiper;
 *   van      delivery livery (a parcel icon in the secondary colour on both flanks), the sliding side door on the kerb side (shut lines,
 *            rails, handle), dark glass panels in the rear doors;
 *   bus      the rear screen (the greenhouse end face shows the seats through it).
 * Pure function of the class: deterministic like the rest of the livery.
 */
import { busBody } from "./car-config";
import { P } from "./parts";
import { Cv, isPaint, FX_RIM, type Ctx } from "./livery-kit";

const col = (c: Ctx, m: number) => Math.floor(m * c.tpm);
const row = (c: Ctx, y: number) => Math.floor(y * c.tpm);

/** A shade line on a paint texel. */
function seam(cv: Cv, i: number, j: number, s: number) {
  if (i >= 0 && j >= 0 && i < cv.w && j < cv.h && isPaint(cv.part[j * cv.w + i])) cv.shade[j * cv.w + i] = Math.min(cv.shade[j * cv.w + i], s);
}

/**
 * Parcel icon (14 x 11 texels, 'x' = secondary colour, top row first): a SOLID cardboard-box block with a lid, a vertical tape strip and a
 * shipping label. The c-look10 icon was an outlined box with an empty inside and read as the letters '3D' / 'DG' at chase distance; a
 * filled block with a light tape cross is a parcel silhouette even at a few pixels.
 */
export const PARCEL = [
  ".xxxxxxxxxxxx.",
  "xxxxxxxxxxxxxx",
  "xxxxxxxxxxxxxx",
  "xxxxxx..xxxxxx",
  "xxxxxx..xxxxxx",
  "xxxxxx..xxxxxx",
  "xxxxxx..x...xx",
  "xxxxxx..x...xx",
  "xxxxxx..x...xx",
  "xxxxxx..xxxxxx",
  ".xxxxxxxxxxxx.",
];
/** Shade per icon row: the lid catches light, the row under it is its shadow, the foot is in shade. */
const PARCEL_SHADE = [1.14, 1.08, 1, 0.82, 1, 1, 1, 1, 1, 1, 0.84];

function parcel(cv: Cv, iCentre: number, jTop: number) {
  PARCEL.forEach((r, k) => {
    for (let x = 0; x < r.length; x++) {
      if (r[x] !== "x") continue;
      const i = iCentre - 7 + x, j = jTop - k;
      if (i < 0 || j < 0 || i >= cv.w || j >= cv.h || !isPaint(cv.part[j * cv.w + i])) continue;
      cv.set(i, j, P.Paint2, PARCEL_SHADE[k], 0);
    }
  });
}

function sideVan(c: Ctx, cv: Cv) {
  const { B, L, tpm } = c;
  const right = cv.key === "right";
  const fa = (L / 2) * (1 - B.S.glassRear);
  if (right) {
    // the sliding door: shut lines front and rear, a top and a bottom rail running on past the rear edge, a handle at the front edge
    const f0 = fa + 0.2, f1 = f0 + 1.55, y0 = B.floorY + 0.3, y1 = c.H - 0.34;
    for (let j = row(c, y0); j <= row(c, y1); j++) { seam(cv, col(c, f0), j, 0.55); seam(cv, col(c, f1), j, 0.55); }
    for (let i = col(c, f0); i <= col(c, f1 + 0.5); i++) { seam(cv, i, row(c, y1), 0.55); seam(cv, i, row(c, y0), 0.6); seam(cv, i, row(c, y0 + 0.5), 0.78); }
    const hj = row(c, y0 + 0.62);
    for (let k = 0; k < 3; k++) cv.set(col(c, f0) + 3 + k, hj, P.Silver, 1.1, 0);
    for (let k = 0; k < 3; k++) seam(cv, col(c, f0) + 3 + k, hj - 1, 0.6);
    parcel(cv, col(c, L - 1.1), row(c, c.H - 0.62));
  } else parcel(cv, col(c, fa + (L - fa) / 2), row(c, c.H - 0.62));
  void tpm;
}

function rearVan(c: Ctx, cv: Cv) {
  // dark glass panels high in the two rear doors (opaque gloss: the cargo is not a cabin)
  const half = cv.w / 2, y0 = row(c, c.H * 0.52), y1 = row(c, c.H * 0.86); // c-night11: taller door windows (the wide slits read as a face's eyes)
  for (const sg of [-1, 1]) {
    const a = Math.round(0.2 * c.tpm), b = Math.round((c.hw - 0.3) * c.tpm);
    for (let j = y0; j < y1; j++) for (let k = a; k < b; k++) {
      const i = sg < 0 ? Math.floor(half) - 1 - k : Math.ceil(half) + k;
      if (!isPaint(cv.part[j * cv.w + i])) continue;
      cv.set(i, j, P.Gloss, j === y1 - 1 ? 1.25 : 1, 0);
    }
  }
}

/** A parked rear wiper on the rear screen: a dark line rising to the right from the screen's lower edge. */
function rearWiper(c: Ctx, cv: Cv) {
  const centre = Math.floor(cv.w / 2);
  let jFoot = -1;
  for (let j = row(c, c.B.beltY); j < cv.h; j++) if (cv.part[j * cv.w + centre] === P.Glass) { jFoot = j + 1; break; }
  if (jFoot < 0) return;
  for (let k = 0; k < 8; k++) {
    const i = centre - 1 + k, j = jFoot + (k >= 6 ? 1 : 0);
    if (cv.at(i, j) === P.Glass) cv.set(i, j, P.Gloss, 1, 0);
  }
}

function rearBus(c: Ctx, cv: Cv) {
  // the rear screen: a gloss frame, glass inside (the greenhouse end face is a see-through quad)
  const hwG = c.hw - 0.24, j0 = row(c, 1.5), j1 = row(c, c.H - 0.4);
  for (let j = j0; j < j1; j++) for (let i = 0; i < cv.w; i++) {
    const ax = Math.abs(i + 0.5 - cv.w / 2) / c.tpm;
    if (ax > hwG) continue;
    const edge = j === j0 || j === j1 - 1 || ax > hwG - 1.2 / c.tpm;
    cv.set(i, j, edge ? P.Gloss : P.Glass, 1, 0);
  }
}

/**
 * c-night11: the sedan's tail light bar (sedan, taxi and police share the body, the plainest car from behind). The plate sits in the tail
 * lamps' band, so the bar takes the lamps' top texel row: a 1-texel red LED strip joins the two tail lamps
 * (a dim lens: it glows at night and flares with the brake lights). Paint texels only, so the plate, the badge, the lettering and every
 * garage livery pattern stay as they were.
 */
function rearSedan(c: Ctx, cv: Cv) {
  const sp = c.look.tail, tpm = c.tpm;
  // the lamps' top texel row (the texel whose centre is at or below the lamp's top edge)
  let j0 = Math.floor((c.tailTop - sp.drop) * tpm - 0.5);
  if (!isPaint(cv.at(Math.floor(cv.w / 2), j0))) j0++; // the police plate reaches the lamps' top row: the bar rides one texel higher
  const inner = sp.x0 * c.hw;
  for (let i = 0; i < cv.w; i++) {
    const ax = Math.abs(i + 0.5 - cv.w / 2) / tpm;
    if (ax >= inner + 0.5 / tpm) continue; // out to the reverse lens
    if (isPaint(cv.at(i, j0))) cv.set(i, j0, P.Tail, 1, FX_RIM);
  }
}

function sideSedan(c: Ctx, cv: Cv) {
  const { B, L } = c;
  // a chrome sill line under the side windows, door front to rear
  const j = row(c, B.beltY) - 1;
  const fA = L / 2 + B.zOf(B.S.cabF) + 0.12, fB = L / 2 + B.zOf(B.S.cabR) - 0.1;
  for (let i = col(c, fA); i < col(c, fB); i++) if (isPaint(cv.at(i, j))) cv.set(i, j, P.Paint2, 0.95, 0);

}

/** Class decals of the c-look10 beauty pass (no-op for the classes it does not touch). */
export function decorateClass(c: Ctx, cv: Cv) {
  const id = c.cls.look;
  const side = cv.key === "right" || cv.key === "left";
  if (id === "van") {
    if (side) sideVan(c, cv);
    else if (cv.key === "rear") rearVan(c, cv);
  } else if (busBody(c.cls)) {
    if (cv.key === "rear") rearBus(c, cv);
  } else if (id === "sedan" || id === "taxi" || id === "police") {
    if (id === "sedan" && side) sideSedan(c, cv);
    else if (cv.key === "rear") rearSedan(c, cv);
  } else if ((id === "compact" || id === "suv") && cv.key === "rear") rearWiper(c, cv);
}
