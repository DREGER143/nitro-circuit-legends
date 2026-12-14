// Body programs supply loft dimensions and assemble own and adapted car records.
import { handling, type Handling } from "./handling";
// Body programs resolve a few dimensional overrides into vehicle-local loft and wheel stations.
import type { PixelLook } from "./pixel/car-config";
import { workCars } from "./work-cars";
import { sportsCars } from "./sports-cars";
import { streetCars } from "./street-cars";
import { adaptedCars } from "./adapted-cars";
import { serviceCars } from "./service-cars";
import { middleEastCars } from "./middle-east-cars";
import { europeanCars } from "./european-cars";
import { tokyoCars } from "./tokyo-cars";

export interface BodyDimensions {
  cabOver?: boolean;
  serviceRoof?: number;
  passengerRows?: number[];
  roofCrown?: number;
  cargoRise?: number;
  rearDoorEdge?: number;
  headlampShape?: "rectangular" | "round";
  roofSignLength?: number;
  length: number;
  width: number;
  height: number;
  base: number;
  radius: number;
  tyre: number;
  clearance: number;
  belt: number;
  nose: number;
  tail: number;
  cab: [number, number, number, number];
  tumble: number;
  frontWidth: number;
  rearWidth: number;
  seatZ: [number, number];
  seatY: number;
  seatOffset?: number;
  seats: number;
  archFlare: number;
  trackOffset: number;
  wheel: "chrome" | "dish" | "spoke" | "utility" | "steel" | "cover" | "vented";
  sideDoors: 2 | 4;
  split: number;
}
type Changes = Partial<BodyDimensions>;

function resize(base: BodyDimensions, changes: Changes): BodyDimensions {
  const length = (changes.length ?? base.length) / base.length;
  const height = (changes.height ?? base.height) / base.height;
  const along = (value: number) => value * length;
  const up = (value: number) => value * height;
  return {
    ...base,
    base: along(base.base),
    belt: up(base.belt),
    nose: up(base.nose),
    tail: up(base.tail),
    cab: [along(base.cab[0]), along(base.cab[1]), along(base.cab[2]), along(base.cab[3])],
    seatZ: [along(base.seatZ[0]), along(base.seatZ[1])],
    seatY: up(base.seatY),
    split: along(base.split),
    ...changes
  };
}

const saloon: BodyDimensions = {
  length: 5.24,
  width: 2.025,
  height: 1.52,
  base: 3.06,
  radius: 0.392,
  tyre: 0.274,
  clearance: 0.205,
  belt: 0.945,
  nose: 0.87,
  tail: 0.928,
  cab: [-1.59, -1.06, 0.44, 1.24],
  tumble: 0.78,
  frontWidth: 0.897,
  rearWidth: 0.895,
  seatZ: [0.25, -0.77],
  seatY: 0.423,
  seats: 4,
  archFlare: 0,
  trackOffset: 0.032,
  wheel: "chrome",
  sideDoors: 4,
  split: -0.17
};

const hatch: BodyDimensions = {
  length: 3.78,
  width: 1.71,
  height: 1.5,
  base: 2.42,
  radius: 0.302,
  tyre: 0.19,
  clearance: 0.18,
  belt: 0.905,
  nose: 0.675,
  tail: 0.885,
  cab: [-1.68, -1.34, 0.36, 1.02],
  tumble: 0.76,
  frontWidth: 0.66,
  rearWidth: 0.76,
  seatZ: [0.18, -0.69],
  seatY: 0.403,
  seats: 4,
  archFlare: 0,
  trackOffset: -0.012,
  wheel: "spoke",
  sideDoors: 2,
  split: -0.67
};

const utility: BodyDimensions = {
  length: 5.65,
  width: 2.08,
  height: 2.14,
  base: 3.45,
  radius: 0.477,
  tyre: 0.315,
  clearance: 0.465,
  belt: 1.39,
  nose: 1.335,
  tail: 1.39,
  cab: [-0.94, -0.84, 0.83, 1.44],
  tumble: 0.88,
  frontWidth: 0.968,
  rearWidth: 0.976,
  seatZ: [0.55, -0.44],
  seatY: 0.925,
  seats: 4,
  archFlare: 0.1,
  trackOffset: 0.148,
  wheel: "utility",
  sideDoors: 4,
  split: -0.02
};

export const bodyPrograms = {
  openCoupe: (changes: Changes) => resize({ ...saloon, sideDoors: 2, seats: 2, wheel: "chrome", clearance: 0.135 }, changes),
  coupe: (changes: Changes) => resize({ ...saloon, sideDoors: 2, seats: 2, wheel: "spoke" }, changes),
  box: (changes: Changes) =>
    resize({ ...utility, archFlare: 0, trackOffset: -0.06, wheel: "dish" }, changes),
  bus: (changes: Changes) => resize({ ...saloon, trackOffset: -0.1, wheel: "dish" }, changes),
  saloon: (changes: Changes) => resize(saloon, changes),
  hatch: (changes: Changes) => resize(hatch, changes),
  utility: (changes: Changes) => resize(utility, changes)
};
export type BodyProgram = keyof typeof bodyPrograms;
export type AddOn =
  | "roofCone"
  | "roofSign"
  | "lightBar"
  | "pushBar"
  | "spotLamp"
  | "wingMirrors"
  | "dropSides"
  | "bed"
  | "bullBar"
  | "sideSteps"
  | "rollBar"
  | "rackBars"
  | "spareWheel"
  | "slidingDoor"
  | "roofRack"
  | "spoiler"
  | "scoop"
  | "cargoBox"
  | "destinationBoard"
  | "ladder"
  | "roofLadder"
  | "barnDoors";
export interface Livery {
  roof?: "trim";
  doors?: "trim";
  band?: "wide" | "thin" | "checker";
  stripes?: boolean;
  chrome?: boolean;
  word?: "TAXI" | "POLICE" | "BUS" | "AMBULANCE" | "FIRE";
}
export interface CarRecord {
  pixel: PixelLook;
  id: string;
  basedOn?: string;
  handling: Handling;
  class: string;
  style: string;
  role: "police" | "taxi" | "civilian" | "bus-line" | "delivery" | "ambulance" | "fire";
  label: string;
  /** Factory sign text, in the same alphabet as a creator override. */
  words?: string;
  body: BodyProgram;
  parameters: Changes;
  addOns: AddOn[];
  livery: Livery;
  driverSide: "left" | "right";
  paints: string[];
  trim: string;
}
const originalCars: CarRecord[] = [
  {
    id: "police/american/1",
    pixel: { style: "sedan", recipe: "police", look: "police", wheels: "steel", rims: "#424e57", rimScale: .88 },
    handling: handling(1840, 0.54, 0.13, "rear", 62),
    class: "police",
    style: "american",
    role: "police",
    label: "Full-size cruiser saloon",
    body: "saloon",
    parameters: {},
    addOns: ["lightBar", "pushBar", "spotLamp"],
    livery: { doors: "trim", roof: "trim", chrome: true },
    paints: ["#f1eee2"],
    trim: "#141b2c",
    driverSide: "left"
  },
  {
    id: "taxi/tokyo/1", words: "TAXI",
    pixel: { doorLettering: true, style: "highCab", recipe: "taxi", look: "square", fittedDoors: true, wheels: "disc", pattern: "rally" },
    handling: handling(1350, 0.58, 0.08, "rear", 44),
    class: "taxi",
    style: "tokyo",
    role: "taxi",
    label: "High-roof metropolitan taxi",
    body: "saloon",
    parameters: {
      length: 4.18,
      width: 1.67,
      height: 1.69,
      base: 2.56,
      radius: 0.285,
      tyre: 0.178,
      clearance: 0.18,
      belt: 0.955,
      nose: 0.79,
      tail: 0.89,
      cab: [-1.55, -1.29, 0.64, 1.19],
      tumble: 0.89,
      frontWidth: 0.94,
      rearWidth: 0.88,
      seatZ: [0.2, -0.76],
      seatY: 0.59,
      wheel: "cover",
      trackOffset: -0.012,
      split: -0.15
    },
    addOns: ["roofSign", "wingMirrors"],
    livery: { roof: "trim", band: "wide", chrome: true, word: "TAXI" },
    paints: ["#203c3e"],
    trim: "#e3c995",
    driverSide: "right"
  },
  {
    id: "compact/european/1",
    pixel: { style: "hotHatch", recipe: "compact", look: "pressed", rimScale: 1.12, fittedDoors: true, wheels: "cast", pattern: "rally", rims: "#c4ccb8" },
    handling: handling(1020, 0.49, 0.17, "front", 44),
    class: "compact",
    style: "european",
    role: "civilian",
    label: "Three-door hatchback",
    body: "hatch",
    parameters: { roofCrown: 0.081, wheel: "vented", base: 2.48, frontWidth: 0.73, rearWidth: 0.75 },
    addOns: [],
    livery: { band: "thin" },
    paints: ["#c04a3b", "#658a78", "#3c799a", "#e0e2da"],
    trim: "#404952",
    driverSide: "left"
  },
  {
    id: "pickup/middle-east/1",
    pixel: { style: "crewPickup", recipe: "crewPickup", look: "crewPickup", fittedDoors: true, wheels: "utility", pattern: "band", mirrors: "chrome" },
    handling: handling(2210, 0.85, 0.16, "all", 45),
    class: "pickup",
    style: "middle-east",
    role: "civilian",
    label: "Double-cab utility pickup",
    body: "utility",
    parameters: {
      height: 2.22,
      width: 2.12,
      cab: [-0.98, -0.91, 0.97, 1.39],
      tumble: 0.94,
      archFlare: 0.12,
      trackOffset: 0.155
    },
    addOns: ["bed", "bullBar", "sideSteps", "rollBar"],
    livery: { band: "thin" },
    paints: ["#d7c39c", "#ebe9df", "#a5957d", "#b7bdba"],
    trim: "#555956",
    driverSide: "left"
  },
  {
    id: "compact/american/1",
    pixel: { style:"compact", recipe:"compact", look:"compact", fittedDoors:true, contrastRoof:true, roof:"rack", wheels:"cover", mirrors:"dark", bumper:"body" },
    handling: handling(1240, 0.48, 0.16, "front", 47),
    class: "compact",
    style: "american",
    role: "civilian",
    label: "Short city hatch",
    body: "hatch",
    parameters: {
      length: 4.045,
      width: 1.79,
      height: 1.382,
      base: 2.54,
      clearance: 0.148,
      belt: 0.83,
      nose: 0.684,
      tail: 0.846,
      seatY: 0.284,
      seatZ: [0.01, -0.79],
      frontWidth: 0.843,
      rearWidth: 0.875,
      tumble: 0.77,
      cab: [-1.83, -1.44, 0.146, 0.855],
      split: -0.79,
      wheel: "dish",
      radius: 0.303,
      headlampShape: "rectangular"
    },
    addOns: [],
    livery: { band: "thin" },
    driverSide: "left",
    paints: ["#e8952d", "#327f79", "#d73c49", "#4eabc8", "#d8d8d4"],
    trim: "#333c48"
  },
  {
    id: "sedan/american/1",
    pixel: { style: "sedan", recipe: "sedan", look: "sedan", contrastRoof:true, wheels:"dish", mirrors:"chrome", bumper:"chrome" },
    handling: handling(1560, 0.54, 0.1, "rear", 55),
    class: "sedan",
    style: "american",
    role: "civilian",
    label: "Full-size chrome saloon",
    body: "saloon",
    parameters: {
      length: 5.36,
      width: 1.99,
      height: 1.49,
      seatY: 0.395,
      cab: [-1.51, -0.99, 0.48, 1.25],
      frontWidth: 0.95
    },
    addOns: [],
    livery: { chrome: true, band: "thin" },
    driverSide: "left",
    paints: ["#327f79", "#438bbd", "#a52f3d", "#bc7943", "#aebec6"],
    trim: "#eadcc3"
  },
  {
    id: "taxi/american/1",
    pixel: { style: "sedan", recipe: "taxi", look: "taxi", wheels: "dish", whitewall: true, rims: "#bbccca" },
    handling: handling(1660, 0.57, 0.09, "rear", 48),
    class: "taxi",
    style: "american",
    role: "taxi",
    label: "Checker-band street cab",
    body: "saloon",
    parameters: {
      length: 4.96,
      width: 1.96,
      height: 1.68,
      cab: [-1.71, -1.39, 0.57, 1.21],
      tumble: 0.85,
      wheel: "dish",
      roofSignLength: 1.44
    },
    addOns: ["roofSign"],
    livery: { band: "checker", chrome: true, word: "TAXI" },
    driverSide: "left",
    paints: ["#ffbf16"],
    trim: "#262b31"
  },
  {
    id: "sports/american/1",
    pixel: { style: "sports", recipe: "sports", look: "sports", pattern:"band", wheels:"spoke", mirrors:"body", bumper:"dark" },
    handling: handling(1430, 0.41, -0.17, "rear", 74),
    class: "sports",
    style: "american",
    role: "civilian",
    label: "Low wedge sports coupe",
    body: "coupe",
    parameters: {
      length: 4.52,
      width: 2.03,
      height: 1.364,
      base: 2.64,
      radius: 0.323,
      tyre: 0.27,
      belt: 0.82,
      nose: 0.59,
      tail: 0.84,
      clearance: 0.13,
      archFlare: 0.035,
      cab: [-1.24, -0.66, 0.13, 1.16],
      tumble: 0.73,
      frontWidth: 0.74,
      rearWidth: 0.88,
      split: -0.91,
      seatY: 0.27,
      seatZ: [-0.1, -0.72]
    },
    addOns: ["spoiler"],
    livery: { band: "thin" },
    driverSide: "left",
    paints: ["#f15c2f", "#1688ac", "#b52040", "#eece36", "#d8d8d4"],
    trim: "#373943"
  },
  {
    id: "muscle/american/1",
    pixel: { style:"fourSeatMuscle", recipe:"muscle", look:"muscle", spoiler:"lip", fittedDoors:true, pattern:"twinStripes", wheels:"chrome", mirrors:"chrome", bumper:"chrome" },
    handling: handling(1740, 0.49, 0.13, "rear", 65),
    class: "muscle",
    style: "american",
    role: "civilian",
    label: "Long-bonnet fastback coupe",
    body: "coupe",
    parameters: {
      length: 5.14,
      width: 2.05,
      height: 1.432,
      cab: [-2.29, -1.37, -0.24, 0.51],
      seats: 4,
      split: -1.08,
      seatZ: [-0.3, -1.19],
      seatY: 0.34,
      wheel: "chrome",
      frontWidth: 0.98,
      rearWidth: 0.96,
      belt: 0.89,
      tail: 0.87,
      nose: 0.84
    },
    addOns: ["scoop"],
    livery: { stripes: true, chrome: true },
    driverSide: "left",
    paints: ["#1d1f22", "#af263e", "#e48531", "#5387ae", "#f4f4f2"],
    trim: "#f4f4f2"
  },
  {
    id: "suv/american/1",
    pixel: { style:"suv", recipe:"suv", look:"suv", fittedDoors:true, pattern:"split", wheels:"utility", mirrors:"dark", bumper:"dark" },
    handling: handling(2160, 0.81, 0.06, "all", 48),
    class: "suv",
    style: "american",
    role: "civilian",
    label: "High-roof trail wagon",
    body: "hatch",
    parameters: {
      length: 4.9,
      width: 2,
      height: 1.85,
      base: 2.9,
      radius: 0.4,
      tyre: 0.26,
      clearance: 0.33,
      wheel: "utility",
      archFlare: 0.065,
      trackOffset: 0.08,
      cab: [-2.32, -2.17, 0.55, 1.32],
      seatZ: [0.47, -0.68],
      seatY: 0.69,
      sideDoors: 4,
      split: -0.15,
      belt: 1.14,
      tail: 1.1,
      nose: 1.06,
      frontWidth: 0.95,
      rearWidth: 0.94,
      tumble: 0.9
    },
    addOns: ["roofRack"],
    livery: { band: "wide" },
    driverSide: "left",
    paints: ["#477a5f", "#a44442", "#496f91", "#db8650", "#d8d8d4"],
    trim: "#303b45"
  },
  {
    id: "van/american/1",
    pixel: { style:"van", recipe:"van", look:"van", fittedDoors:true, roof:"rack", wheels:"steel", mirrors:"dark", bumper:"body" },
    handling: handling(2370, 0.9, 0.24, "rear", 40),
    class: "van",
    style: "american",
    role: "delivery",
    label: "High-roof panel van",
    body: "box",
    parameters: {
      length: 5.3,
      width: 2.05,
      height: 2.3,
      base: 3.3,
      radius: 0.38,
      tyre: 0.24,
      clearance: 0.25,
      cab: [-2.53, -2.45, 1.22, 2.08],
      seatZ: [0.98, 0],
      seatY: 0.81,
      seats: 2,
      sideDoors: 2,
      split: 0.42,
      belt: 1.29,
      nose: 0.96,
      tail: 1.25,
      tumble: 0.93
    },
    addOns: ["cargoBox", "slidingDoor"],
    livery: { band: "thin" },
    driverSide: "left",
    paints: ["#4b9abe", "#2f7d6e", "#bc7943", "#d73c49", "#f4f4f2"],
    trim: "#2f6fb8"
  },
  {
    id: "pickup/american/1",
    pixel: { style:"pickup", recipe:"pickup", look:"pickup", rimScale:.85, rims:"#8e9993", fittedDoors:true, pattern:"rally", wheels:"steel", mirrors:"chrome", bumper:"chrome" },
    handling: handling(2410, 0.87, 0.25, "all", 46),
    class: "pickup",
    style: "american",
    role: "civilian",
    label: "Long-bed single-cab pickup",
    body: "utility",
    parameters: {
      length: 6.12,
      width: 2.17,
      height: 2.23,
      base: 3.7,
      radius: 0.5,
      tyre: 0.33,
      cab: [0.05, 0.16, 1.13, 1.75],
      seats: 2,
      sideDoors: 2,
      split: 0.15,
      seatZ: [0.74, 0.45],
      frontWidth: 0.98,
      nose: 1.41
    },
    addOns: ["bed", "sideSteps"],
    livery: { chrome: true, band: "thin" },
    driverSide: "left",
    paints: ["#b8342a", "#3776b4", "#e8952d", "#668c7b", "#d8d8d4"],
    trim: "#edd5af"
  },
  {
    id: "bus/american/1",
    pixel: { style:"bus", recipe:"bus", look:"bus", wheels:"utility", rims:"#95aaa8", fittedDoors:true },
    handling: handling(12000, 1.13, -0.31, "rear", 29),
    class: "bus",
    style: "american",
    role: "bus-line",
    label: "Two-door city transit bus",
    body: "bus",
    parameters: {
      length: 11,
      width: 2.5,
      height: 3.1,
      base: 6.6,
      radius: 0.5,
      tyre: 0.3,
      clearance: 0.29,
      cab: [-5.36, -5.27, 5.08, 5.37],
      seatZ: [4.45, -4.048],
      seatY: 1.13,
      seats: 19,
      belt: 1.48,
      nose: 1.45,
      tail: 1.44,
      tumble: 0.93,
      frontWidth: 0.96,
      rearWidth: 0.96
    },
    addOns: ["destinationBoard"],
    livery: { band: "wide", roof: "trim", word: "BUS" },
    driverSide: "left",
    paints: ["#2f7d6e", "#267f95", "#ac5145", "#477a5f"],
    trim: "#f0e6cc"
  },
  ...tokyoCars,
  ...europeanCars,
  ...middleEastCars,
  ...serviceCars
];

const ownCars = [...originalCars, ...streetCars(originalCars)];
export const carRecords = [...ownCars, ...adaptedCars(ownCars), ...sportsCars, ...workCars];
