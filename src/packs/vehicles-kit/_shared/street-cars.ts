// These records set the dimensions, equipment and colours of the regional everyday cars.
import { handling } from "./handling";
import type { CarRecord } from "./body-programs";

export function streetCars(own: CarRecord[]): CarRecord[] {
  const estate = own.find((row) => row.id === "sedan/european/1")!;
  const cab = own.find((row) => row.id === "taxi/middle-east/1")!;
  return [
    {
      id: "van/tokyo/1",
      pixel: { style: "keiVan", recipe: "keiVan", look: "keiVan", fittedDoors: true, wheels: "cover", pattern: "band" },
      class: "van",
      style: "tokyo",
      role: "delivery",
      label: "Cab-forward kei panel van",
      body: "box",
      driverSide: "right",
      handling: handling(930, 0.63, 0.11, "rear", 32),
      parameters: {
        length: 3.39, width: 1.475, height: 1.9, base: 2.38, radius: 0.27, tyre: 0.155,
        clearance: 0.17, belt: 1.015, nose: 0.943, tail: 1.015,
        cab: [-1.62, -1.55, 1.22, 1.56], tumble: 0.947, frontWidth: 0.95, rearWidth: 0.97,
        seats: 2, sideDoors: 2, seatZ: [0.78, 0], seatY: 0.65, seatOffset: 0.3,
        split: 0.12, wheel: "cover", roofCrown: 0.035
      },
      addOns: ["cargoBox", "slidingDoor"], livery: { band: "thin" },
      paints: ["#e9ece7", "#abc6b6", "#c4d3d8"], trim: "#227985"
    },
    {
      id: "sedan/tokyo/1",
      pixel: { style: "townSaloon", recipe: "sedan", look: "citySquare", fittedDoors: true, wheels: "dish", pattern: "band" },
      class: "sedan",
      style: "tokyo",
      role: "civilian",
      label: "Mid-size city saloon",
      body: "saloon",
      driverSide: "right",
      handling: handling(1370, 0.53, 0.15, "front", 50),
      parameters: {
        length: 4.59, width: 1.735, height: 1.475, base: 2.68, radius: 0.308, tyre: 0.187,
        belt: 0.88, nose: 0.776, tail: 0.902, cab: [-1.62, -1.12, 0.49, 1.25],
        frontWidth: 0.91, rearWidth: 0.89, seatZ: [0.29, -0.76], seatY: 0.39,
        split: -0.21, tumble: 0.855, wheel: "dish"
      },
      addOns: [], livery: { band: "thin" },
      paints: ["#c2dbea", "#e5e4dc", "#849caa"], trim: "#626e73"
    },
    {
      ...estate, id: "taxi/european/1", words: "TAXI",
      pixel: { doorLettering: true, style: "estateCab", recipe: "taxi", look: "pressed", rimScale: .86, fittedDoors: true, wheels: "cover", pattern: "chequer" },
      class: "taxi", role: "taxi", label: "Pale town estate cab",
      parameters: { ...estate.parameters, roofSignLength: 0.98 },
      addOns: ["roofSign"], livery: { band: "thin", word: "TAXI" },
      paints: ["#e8d9af"], trim: "#555649"
    },
    {
      ...cab, id: "sedan/middle-east/1", words: undefined,
      pixel: { style: "townSaloon", recipe: "sedan", look: "wideChrome", fittedDoors: true, wheels: "chrome", contrastRoof: true },
      class: "sedan", role: "civilian",
      label: "Full-size city saloon", addOns: [], livery: { chrome: true },
      paints: ["#f2f0e8", "#b1b7bb", "#d5ccae"], trim: "#7e695a"
    },
    {
      id: "compact/middle-east/1",
      pixel: { style: "townSaloon", recipe: "sedan", look: "desertSill", fittedDoors: true, wheels: "cover", mirrors: "chrome" },
      class: "compact",
      style: "middle-east",
      role: "civilian",
      label: "Short-boot city saloon",
      body: "saloon",
      driverSide: "left",
      handling: handling(1110, 0.5, 0.15, "front", 43),
      parameters: {
        length: 4.025, width: 1.687, height: 1.525, base: 2.48,
        radius: 0.292, tyre: 0.167, belt: 0.884, nose: 0.746, tail: 0.883,
        cab: [-1.55, -1.25, 0.53, 1.21], seatZ: [0.31, -0.7], seatY: 0.42,
        split: -0.12, tumble: 0.862, frontWidth: 0.846, rearWidth: 0.875, wheel: "cover"
      },
      addOns: [], livery: {}, paints: ["#ecdab6", "#ac7964", "#7d998b", "#eeeae1"], trim: "#626762"
    },
    iceCreamVan()
  ];
}

function iceCreamVan(): CarRecord {
  return {
    id: "van/american/3",
    pixel: { style:"van", recipe:"icecream", look:"icecream", fittedDoors:true, contrastRoof:true },
    class: "van",
    style: "american",
    role: "delivery",
    label: "Ice-cream van",
    body: "box",
    driverSide: "left",
    handling: handling(2650, 0.92, 0.16, "rear", 32),
    parameters: {
      length: 5.46, width: 2.06, height: 2.49, base: 3.38, radius: 0.37, tyre: 0.23,
      clearance: 0.22, belt: 1.25, nose: 1.04, tail: 1.27,
      cab: [-2.61, -2.54, 1.61, 2.24], tumble: 0.95, seats: 2, sideDoors: 2,
      seatZ: [1.12, 0], seatY: 0.84, split: 0.48, wheel: "cover"
    },
    words: "ICE CREAM",
    addOns: ["cargoBox", "roofCone"], livery: { roof: "trim", doors: "trim" },
    paints: ["#f6b8c8", "#95bdbe", "#f2e2be"], trim: "#fff3df"
  };
}
