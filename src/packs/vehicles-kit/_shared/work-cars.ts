// Adapted from Voxel Vice revision 4d705376, src/config/vehicles.ts.
import type { CarRecord } from "./body-programs";
import { handling } from "./handling";

export const workCars: CarRecord[] = [
  {
    id: "van/american/4",
    label: "Armoured response van",
    class: "van",
    style: "american",
    role: "police",
    body: "utility",
    driverSide: "left",
    handling: handling(4200, 0.85, 0.14, "all", 50),
    pixel: { style: "responseVan", recipe: "swat", look: "swat", contrastRoof: true, fittedDoors: true },
    parameters: {
      length: 5.24,
      width: 2.2,
      height: 2.45,
      base: 3.04,
      radius: 0.44,
      tyre: 0.3,
      trackOffset: -0.05,
      cab: [-2.606, -2.578, 1.388, 2.06],
      seatZ: [0.97, -0.66],
      seatY: 0.83,
      seats: 4,
      sideDoors: 2,
      split: 0.27,
      belt: 1.22,
      tail: 1.22,
      nose: 1.04,
      clearance: 0.28
    },
    addOns: ["lightBar", "pushBar", "barnDoors"],
    livery: { band: "thin" },
    paints: ["#202831"],
    trim: "#aab4c1"
  },
  {
    id: "truck/american/3",
    label: "Fuel tanker",
    class: "truck",
    style: "american",
    role: "delivery",
    body: "utility",
    driverSide: "left",
    handling: handling(11000, 1, -0.22, "rear", 30),
    pixel: { style: "tanker", recipe: "tanker", look: "tanker", fittedDoors: true },
    parameters: {
      length: 8.6,
      width: 2.5,
      height: 2.7,
      base: 5,
      radius: 0.5,
      tyre: 0.32,
      trackOffset: -0.08,
      cab: [2.021, 2.15, 4.085, 4.257],
      seatZ: [3.12, 2.6],
      seatY: 1.03,
      seats: 2,
      sideDoors: 2,
      split: 2.21,
      belt: 1.55,
      nose: 1.43,
      clearance: 0.37
    },
    addOns: [],
    livery: { band: "thin" },
    paints: ["#c83b34", "#3776b4", "#e8952d", "#f4f4f2"],
    trim: "#d9dee4"
  }
];
