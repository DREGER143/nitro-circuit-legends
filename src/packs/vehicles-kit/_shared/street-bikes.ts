// Town-bike and roadster dimensions set the riding posture, wheels and luggage on each street.
import type { BikeRecord } from "./bike-design";
import { handling } from "./handling";

export const townBikes: BikeRecord[] = [
  {
    id: "bicycle/european/1", class: "bicycle", style: "european", role: "civilian",
    label: "Upright basket town bicycle", body: "diamond", driverSide: "left",
    handling: handling(91, 0.86, -0.06, "rear", 7.5),
    parameters: {
      wheelBase: 1.145, wheelRadius: 0.346, tyre: 0.049, saddle: [0, 0.837, -0.155],
      grip: [0.29, 1.143, 0.217], foot: [0.123, 0.329, 0.175], crank: [0, 0.329, 0.014]
    },
    addOns: ["basket"], livery: {},
    paints: ["#8eab9c", "#a45344", "#7298a8"], trim: "#694737"
  },
  {
    id: "motorbike/european/1", class: "motorbike", style: "european", role: "civilian",
    label: "Short-wheelbase touring twin", body: "roadster", driverSide: "left",
    handling: handling(212, 0.61, -0.035, "rear", 48),
    parameters: {
      wheelBase: 1.386, wheelRadius: 0.316, tyre: 0.132, saddle: [0, 0.744, -0.155],
      grip: [0.307, 1.025, 0.306], foot: [0.17, 0.363, -0.077], pillion: [0, 0.773, -0.49]
    },
    addOns: ["mirrors", "panniers"], livery: { band: true },
    paints: ["#a45344", "#7c8c64", "#8499ac"], trim: "#694737"
  }
];

export function adaptedBikes(own: BikeRecord[]): BikeRecord[] {
  function adapt(
    style: "tokyo" | "middle-east", basedOn: string, paints: string[], trim: string
  ): BikeRecord {
    const source = own.find((row) => row.id === basedOn)!;
    return {
      ...source, style, basedOn, paints, trim, id: [source.class, style, 1].join("/"),
      driverSide: style === "tokyo" ? "right" : "left"
    };
  }
  return [
    adapt("tokyo", "motorbike/middle-east/1", ["#849caa", "#e9ece7", "#abc6b6"], "#495254"),
    adapt("tokyo", "bicycle/european/1", ["#e2b9be", "#8cdbb5", "#c2dbea"], "#635347"),
    adapt("middle-east", "scooter/american/1", ["#d7c39c", "#b1b7bb", "#ebe9df"], "#524d48"),
    adapt("middle-east", "bicycle/american/1", ["#adb6b9", "#d3c3a3", "#383e42"], "#51483d")
  ];
}
