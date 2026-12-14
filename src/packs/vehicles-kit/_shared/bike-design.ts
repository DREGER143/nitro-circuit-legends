// Bike records determine frame stations, riding targets, entry side and lamp circuits.
import { handling, type Handling } from "./handling";
import { townBikes, adaptedBikes } from "./street-bikes";
import type { Vec3 } from "./modeling";
import type { Lamp } from "./design";

type Frame = "roadster" | "stepThrough" | "diamond";
interface BikeDimensions {
  wheelBase: number;
  wheelRadius: number;
  tyre: number;
  saddle: Vec3;
  grip: Vec3;
  foot: Vec3;
  pillion?: Vec3;
  crank?: Vec3;
}
export interface BikeRecord {
  id: string;
  basedOn?: string;
  handling: Handling;
  class: "motorbike" | "scooter" | "bicycle";
  style: "american" | "tokyo" | "european" | "middle-east";
  label: string;
  role: "civilian";
  body: Frame;
  parameters: Partial<BikeDimensions>;
  addOns: readonly ("rearRack" | "mirrors" | "topBox" | "valancedFender" | "carrier" | "basket" | "panniers")[];
  livery: { band?: boolean };
  paints: string[];
  trim: string;
  driverSide: "left" | "right";
}
const frames: Record<Frame, BikeDimensions> = {
  roadster: {
    wheelBase: 1.49,
    wheelRadius: 0.331,
    tyre: 0.15,
    saddle: [0, 0.755, -0.19],
    grip: [0.326, 1.075, 0.314],
    foot: [0.185, 0.365, -0.052],
    pillion: [0, 0.824, -0.57]
  },
  stepThrough: {
    wheelBase: 1.26,
    wheelRadius: 0.245,
    tyre: 0.116,
    saddle: [0, 0.729, -0.14],
    grip: [0.295, 1.087, 0.29],
    foot: [0.135, 0.26, 0.146],
    pillion: [0, 0.759, -0.5]
  },
  diamond: {
    wheelBase: 1.095,
    wheelRadius: 0.35,
    tyre: 0.046,
    saddle: [0, 0.865, -0.14],
    grip: [0.264, 1.021, 0.303],
    foot: [0.123, 0.34, 0.175],
    crank: [0, 0.34, 0.014]
  }
};
const originals: BikeRecord[] = [
  {
    id: "motorbike/american/1",
    handling: handling(285, 0.63, -0.04, "rear", 55),
    class: "motorbike",
    style: "american",
    role: "civilian",
    label: "Twin-cylinder road bike",
    body: "roadster",
    parameters: {},
    addOns: ["mirrors"],
    livery: { band: true },
    paints: ["#bf303d", "#284f75", "#ddc6a0"],
    trim: "#373c42",
    driverSide: "left"
  },
  {
    id: "scooter/american/1",
    handling: handling(125, 0.55, -0.08, "rear", 18.5),
    class: "scooter",
    style: "american",
    role: "civilian",
    label: "Step-through city scooter",
    body: "stepThrough",
    parameters: {},
    addOns: ["mirrors"],
    livery: { band: true },
    paints: ["#75c7ac", "#db8650", "#ece3ca"],
    trim: "#39464b",
    driverSide: "left"
  },
  {
    id: "bicycle/american/1",
    handling: handling(88, 0.83, -0.06, "rear", 9),
    class: "bicycle",
    style: "american",
    role: "civilian",
    label: "Diamond-frame commuter bicycle",
    body: "diamond",
    parameters: {},
    addOns: ["rearRack"],
    livery: {},
    paints: ["#e8952d", "#4b9abe", "#ae384e"],
    trim: "#3a4144",
    driverSide: "left"
  },
  {
    id: "motorbike/middle-east/1",
    handling: handling(175, 0.6, -0.04, "rear", 35),
    class: "motorbike",
    style: "middle-east",
    role: "civilian",
    label: "Small commuter motorcycle",
    body: "roadster",
    parameters: {
      wheelBase: 1.3,
      wheelRadius: 0.294,
      tyre: 0.104,
      saddle: [0, 0.702, -0.14],
      grip: [0.293, 1.028, 0.271],
      foot: [0.159, 0.343, -0.019],
      pillion: [0, 0.725, -0.431]
    },
    addOns: ["mirrors", "carrier"],
    livery: { band: true },
    paints: ["#44494b", "#c6bb9e", "#adb6b9", "#e9e8df"],
    trim: "#b99d70",
    driverSide: "left"
  },
  {
    id: "scooter/european/1",
    handling: handling(118, 0.55, -0.08, "rear", 17.5),
    class: "scooter",
    style: "european",
    role: "civilian",
    label: "Vintage step-through scooter",
    body: "stepThrough",
    parameters: {
      wheelBase: 1.29,
      wheelRadius: 0.233,
      tyre: 0.121,
      saddle: [0, 0.715, -0.16],
      grip: [0.304, 1.056, 0.29],
      foot: [0.138, 0.253, 0.14],
      pillion: [0, 0.724, -0.5]
    },
    addOns: ["mirrors", "valancedFender"],
    livery: { band: true },
    paints: ["#cdac5c", "#a45344", "#8eab9c", "#e8dbbd"],
    trim: "#654b3b",
    driverSide: "left"
  },
  {
    id: "scooter/tokyo/1",
    handling: handling(110, 0.55, -0.07, "rear", 16),
    class: "scooter",
    style: "tokyo",
    role: "civilian",
    label: "Compact city scooter with rear case",
    body: "stepThrough",
    parameters: {
      wheelBase: 1.19,
      wheelRadius: 0.226,
      tyre: 0.102,
      saddle: [0, 0.705, -0.137],
      grip: [0.282, 1.068, 0.272],
      foot: [0.13, 0.24, 0.141],
      pillion: [0, 0.741, -0.485]
    },
    addOns: ["mirrors", "topBox"],
    livery: { band: true },
    paints: ["#c4abe1", "#a8cfc9", "#e6e3d7", "#639891"],
    trim: "#4a4c54",
    driverSide: "right"
  }
];
const ownBikes = [...originals, ...townBikes];
export const bikeRecords = [...ownBikes, ...adaptedBikes(ownBikes)];
export type Bike = BikeRecord & BikeDimensions & { wheelStyle?: string; garage?: boolean; compact?: boolean; pattern?: string; words?: string; number?: string; rims?: string; glow?: string };
export const bikes: Bike[] = bikeRecords.map((record) => ({
  ...record,
  ...frames[record.body],
  ...record.parameters
}));
// Bicycles without a carrier mount their reflector on the seat post.
export function reflectorCentre(bike: Bike): Vec3 {
  return bike.addOns.includes("rearRack")
    ? [0, bike.wheelRadius * 2 + 0.057, -bike.wheelBase / 2 - 0.218]
    : [0, bike.saddle[1] - 0.074, bike.saddle[2] - 0.017];
}
export function bikeLamps(bike: Bike): Lamp[] {
  return bike.body === "diamond" ? ["head"] : ["head", "brake", "indicatorLeft", "indicatorRight"];
}
export function pillionPeg(bike: Bike, side: number): Vec3 {
  return [side * 0.207, bike.wheelRadius + 0.101, -bike.wheelBase * 0.3];
}

export function bikeSockets(bike: Bike): Record<string, Vec3> {
  const entryX = bike.driverSide === "right" ? -0.53 : 0.53;
  const { saddle, foot, grip, crank, pillion } = bike;
  const result: Record<string, Vec3> = {
    seat0: [0, saddle[1] + 0.096, saddle[2]],
    entry0: [entryX, 0, saddle[2]],
    steerLeft: grip,
    steerRight: [-grip[0], grip[1], grip[2]],
    footLeft: foot,
    footRight: [-foot[0], foot[1], crank ? 2 * crank[2] - foot[2] : foot[2]],
    engine: [0, bike.wheelRadius + 0.17, 0.1],
    roofTop: [0, grip[1], grip[2]],
    towFront: [0, bike.wheelRadius, bike.wheelBase / 2],
    towRear: [0, bike.wheelRadius, -bike.wheelBase / 2]
  };
  if (pillion) {
    result.seat1 = [0, pillion[1] + 0.096, pillion[2]];
    result.pillionFootLeft = pillionPeg(bike, 1);
    result.pillionFootRight = pillionPeg(bike, -1);
    result.entry1 = [entryX, 0, pillion[2]];
    result.exhaust = [-0.2, bike.wheelRadius, -bike.wheelBase * 0.5];
  }
  return result;
}
