// Written by contract/sync-kit.mjs from packs/racers-kit. Never edit: change the pack and sync again.
import * as m0 from "./race-item";
import * as m1 from "./race-number";
import * as m2 from "./race-podium";
import * as m3 from "./race-trim";
import * as m4 from "./racer-craft";
import * as m5 from "./racer-kart";

export const PACK_ID = "racers-kit";
export const PACK_VERSION = "0.3.0";
export const modules = {
  "race-item": m0,
  "race-number": m1,
  "race-podium": m2,
  "race-trim": m3,
  "racer-craft": m4,
  "racer-kart": m5,
} as const;
