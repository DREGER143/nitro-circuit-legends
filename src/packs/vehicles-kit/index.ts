// Written by contract/sync-kit.mjs from packs/vehicles-kit. Never edit: change the pack and sync again.
import * as m0 from "./road-freight";
import * as m1 from "./vehicle-car";
import * as m2 from "./vehicle-two-wheeler";

export const PACK_ID = "vehicles-kit";
export const PACK_VERSION = "0.2.0";
export const modules = {
  "road-freight": m0,
  "vehicle-car": m1,
  "vehicle-two-wheeler": m2,
} as const;
