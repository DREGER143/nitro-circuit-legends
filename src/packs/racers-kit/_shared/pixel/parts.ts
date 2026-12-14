// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/parts.ts.
/**
 * render/vehicles/parts.ts — the part ids shared by the voxel car generator, mesher and materials
 * (owner: v1b-cars). The `aux.x` vertex attribute of every voxel face carries one of these; the
 * material (materials/vehicle.ts) turns it into paint / trim / glass / lights.
 */
export const P = {
  /** Instance paint colour. */
  Paint: 0,
  /** Instance secondary colour (police doors, taxi checker, bus band, ...). */
  Paint2: 1,
  /** Black plastic: sills, bumpers, cladding. */
  Trim: 2,
  Head: 3,
  Tail: 4,
  Chrome: 5,
  BarRed: 6,
  BarBlue: 7,
  Interior: 8,
  Reverse: 9,
  /** Taxi roof sign (lit at night). */
  Sign: 10,
  /** Wheel wells: near-black, rough. */
  Well: 11,
  /** Gloss-black pillars / window surround. */
  Gloss: 12,
  /** Amber indicator (blinks for AI turns). */
  Indicator: 13,
  Grille: 14,
  Plate: 15,
  /** Underglow strip: neon colour when the style has neon, black trim otherwise. */
  Neon: 16,
  /** Exposed inner metal revealed when a surface voxel chips off (set by the mesher on internal faces). */
  Inner: 17,
  /** Racing stripe: secondary colour when `stripes` is on, paint otherwise. */
  Stripe: 18,
  Exhaust: 19,
  /** Brushed silver: door handles, roof rails. */
  Silver: 23,
  /** Optional spoiler kits (shown when the style asks for them): ducktail lip, wing, tall wing. */
  SpoilerA: 20,
  SpoilerB: 21,
  SpoilerC: 22,
  /** Glass mesh only. */
  Glass: 30,
  Missing: 31,
  Amber: 32,
  DecalRed: 33,
  Reflector: 34,
} as const;
export const hardwareParts = { body: P.Paint, dark: P.Trim, chrome: P.Chrome } as const;
export type SpoilerKind = "none" | "lip" | "wing" | "tall";
export const SPOILER_PART: Record<Exclude<SpoilerKind, "none">, number> = { lip: P.SpoilerA, wing: P.SpoilerB, tall: P.SpoilerC };
