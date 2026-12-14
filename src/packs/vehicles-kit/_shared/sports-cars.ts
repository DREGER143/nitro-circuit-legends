// The seven new sports cars share their public ids and dimensions in the city and on the track.
import type { CarRecord } from "./body-programs";
import { handling } from "./handling";

export const sportsCars: CarRecord[] = [
  {
    id: "sports/american/2", label: "Pony fastback", class: "sports", style: "american", role: "civilian",
    driverSide: "left", body: "coupe", handling: handling(1510, 0.48, 0.09, "rear", 73),
    parameters: { length: 4.72, width: 1.92, height: 1.38, base: 2.78, radius: 0.345, tyre: 0.245,
      seatZ: [-0.36, -1], seatY: 0.28, split: -1.00, belt: 0.90, clearance: 0.15, nose: 0.83, tail: 0.91 },
    pixel: { style: "fastback", recipe: "muscle", look: "fastback", pattern: "twinStripes", spoiler: "lip" },
    paints: ["#bf303d", "#284f75", "#477a5f", "#d8d8d4"], trim: "#fff5e4", livery: {}, addOns: ["spoiler"]
  },
  {
    id: "sports/american/3", label: "Classic roadster", class: "sports", style: "american", role: "civilian",
    driverSide: "left", body: "openCoupe", handling: handling(1150, 0.44, 0.05, "rear", 68),
    parameters: { length: 4.15, width: 1.80, height: 1.22, base: 2.45, radius: 0.31, tyre: 0.22,
      trackOffset: -0.06, seatZ: [-0.22, -0.8], seatY: 0.26, split: -0.59, belt: 0.71, nose: 0.52, tail: 0.73 },
    pixel: { style: "roadster", recipe: "roadster", look: "roadster", pattern: "split", wheels: "dish", whitewall: true, mirrors:"chrome" },
    paints: ["#f2e2be", "#95bdbe", "#327f79", "#d8d8d4"], trim: "#ac1833", livery: {}, addOns: []
  },
  {
    id: "sports/european/2", label: "Grand tourer", class: "sports", style: "european", role: "civilian",
    driverSide: "left", body: "coupe", handling: handling(1480, 0.43, 0.05, "rear", 76),
    parameters: { length: 4.79, width: 1.88, height: 1.35, base: 2.72, radius: 0.33, tyre: 0.23,
      seatZ: [-0.58, -1.1], seatY: 0.27, split: -1.26, clearance: 0.145, belt: 0.835, nose: 0.61, tail: 0.78 },
    pixel: { style: "tourer", recipe: "sedan", look: "tourer", pattern: "band", contrastRoof: true },
    paints: ["#145344", "#a45344", "#7195a5", "#d9dfda"], trim: "#d0ba8c", livery: {}, addOns: []
  },
  {
    id: "sports/european/3", label: "Mid-engine supercar", class: "sports", style: "european", role: "civilian",
    driverSide: "left", body: "coupe", handling: handling(1370, 0.39, -0.21, "rear", 84),
    parameters: { length: 4.56, width: 2.00, height: 1.30, base: 2.71, radius: 0.335, tyre: 0.265,
      seatZ: [0.12, -0.6], seatY: 0.23, split: -0.52, clearance: 0.13, belt: 0.85, nose: 0.53, tail: 0.90 },
    pixel: { style: "midEngine", recipe: "midEngine", look: "midEngine", pattern: "split", spoiler: "lip" },
    paints: ["#ffd21e", "#145344", "#a85240", "#d9dfda"], trim: "#232831", livery: {}, addOns: ["spoiler"]
  },
  {
    id: "sports/european/4", label: "Hot hatch", class: "sports", style: "european", role: "civilian",
    driverSide: "left", body: "hatch", handling: handling(1240, 0.49, 0.16, "front", 69),
    parameters: { length: 3.96, width: 1.84, height: 1.48, base: 2.48, radius: 0.315, tyre: 0.22,
      seatZ: [0.11, -0.73], seatY: 0.32, split: -0.81, clearance: 0.155, belt: 0.86, nose: 0.68, tail: 0.9 },
    pixel: { style: "hotHatch", recipe: "hotHatch", look: "hotHatch", pattern: "rally" },
    paints: ["#f5f3e8", "#2459ac", "#cdac5c", "#7c8c64"], trim: "#d42335", livery: {}, addOns: []
  },
  {
    id: "sports/european/5", label: "Rally car", class: "sports", style: "european", role: "civilian",
    driverSide: "left", body: "coupe", handling: handling(1330, 0.52, 0.06, "all", 72),
    parameters: { length: 4.18, width: 1.91, height: 1.49, base: 2.48, radius: 0.35, tyre: 0.235,
      seatZ: [-0.11, -0.8], seatY: 0.35, split: -0.85, clearance: 0.21, belt: 0.925, nose: 0.77, tail: 0.98 },
    pixel: { style: "rallyCar", recipe: "rallyCar", look: "rallyCar", pattern: "bolt", number: "27", rims: "#ffe197" },
    paints: ["#2459ac", "#145344", "#a45344", "#d9dfda"], trim: "#ffcf30", livery: {}, addOns: []
  },
  {
    id: "sports/tokyo/2", label: "Tuner coupe", class: "sports", style: "tokyo", role: "civilian",
    driverSide: "right", body: "coupe", handling: handling(1435, 0.42, -0.03, "rear", 78),
    parameters: { length: 4.54, width: 1.96, height: 1.36, base: 2.64, radius: 0.33, tyre: 0.25,
      seatZ: [-0.17, -0.85], seatY: 0.27, split: -0.94, clearance: 0.135, belt: 0.83, nose: 0.71, tail: 0.87 },
    pixel: { style: "tuner", recipe: "tuner", look: "tuner", pattern: "flames", spoiler: "tall" },
    paints: ["#302840", "#458c84", "#c4abe1", "#e9ece7"], trim: "#ff8532", livery: {}, addOns: ["spoiler"]
  }
];
