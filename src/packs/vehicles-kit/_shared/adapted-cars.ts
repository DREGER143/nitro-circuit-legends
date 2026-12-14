// Each derived car keeps a named donor chassis and receives the destination street's trim and controls.
import type { PixelLook } from "./pixel/car-config";
import type { CarRecord, BodyDimensions } from "./body-programs";

type Region = "tokyo" | "european" | "middle-east";
const finishes = {
  tokyo: { paints: ["#a8cfc9", "#c2dbea", "#c4abe1", "#e9ece7"], trim: "#5d6a6e" },
  european: { paints: ["#7298a8", "#af604e", "#85916b", "#e8d9af"], trim: "#4b5556" },
  "middle-east": { paints: ["#d5ccae", "#f2f0e8", "#b1b7bb", "#383e42"], trim: "#686d66" }
};
export function adaptedCars(own: CarRecord[]): CarRecord[] {
  function adapt(
    style: Region, basedOn: string, wheel: BodyDimensions["wheel"],
    changes: Partial<CarRecord> = {}, number = 1
  ): CarRecord {
    const source = own.find((row) => row.id === basedOn)!;
    const finish = finishes[style];
    const swatches: Record<string, number> = { sports: 1, muscle: 2, suv: 0, pickup: 3, bus: 0, truck: 3 };
    const first = finish.paints[swatches[source.class]];
    const paints = [first, ...finish.paints.filter((p) => p !== first)];
    return {
      ...source, ...finish, paints, ...changes,
      parameters: { ...source.parameters, wheel, ...changes.parameters },
      id: [source.class, style, number].join("/"), basedOn, style,
      driverSide: style === "tokyo" ? "right" : "left"
    };
  }
  function cousin(region: Region, donor: string, wheel: BodyDimensions["wheel"], label: string,
    paint: string, trim: string, look: Pick<PixelLook, "look" | "pattern" | "wheels"> & Partial<PixelLook>,
    changes: Partial<CarRecord> = {}, number = 1) {
    const car = adapt(region, donor, wheel, changes, number);
    car.pixel = { ...car.pixel, fittedDoors: true, bumper: undefined, ...look };
    car.label = label;
    car.trim = trim;
    car.paints = [paint, ...car.paints.filter(color => color !== paint)];
    return car;
  }
  const utility: Partial<CarRecord> = {
    addOns: ["bed"], livery: { band: "thin" },
    parameters: { width: 1.85, length: 5.02, height: 1.88, base: 3.03, radius: 0.37,
      tyre: 0.22, clearance: 0.255, nose: 1.03, belt: 1.07, tail: 1.04,
      archFlare: 0.036, trackOffset: 0.015, seatY: 0.6 }
  };
  return [
    cousin("tokyo", "sports/american/1", "spoke", "Square-lamp sport coupe",
      "#298f93", "#dfdfcd", { look: "squareSport", pattern: "rally", wheels: "mesh", mirrors: "body" }),
    cousin("tokyo", "muscle/american/1", "dish", "Square-lamp boulevard coupe",
      "#815d92", "#cabbb3", { look: "square", pattern: "band", wheels: "steel", rims: "#aeb9c3", contrastRoof: true }),
    cousin("tokyo", "suv/american/1", "cover", "Metropolitan trail wagon",
      "#7897b1", "#3a5061", { look: "square", pattern: "split", wheels: "cover", mirrors: "body" }),
    cousin("tokyo", "pickup/middle-east/1", "cover", "Square-lamp crew pickup",
      "#99b3c2", "#355267", { look: "square", wheels: "cover", pattern: "split" }, utility, 2),
    cousin("european", "sports/american/1", "spoke", "Slotted-nose sport coupe",
      "#295f75", "#f2ddab", { look: "pressedSport", rimScale: .86, pattern: "twinStripes", wheels: "cast", rims: "#c4a57d" }),
    cousin("european", "muscle/american/1", "dish", "Long-bonnet club coupe",
      "#934a39", "#e3cba3", { look: "pressed", rimScale: .86, pattern: "rally", wheels: "vented", mirrors: "dark" }),
    cousin("european", "suv/american/1", "vented", "Touring utility wagon",
      "#537966", "#dfd9bf", { look: "touringTail", rimScale: .86, pattern: "band", wheels: "steel", contrastRoof: true }),
    cousin("european", "pickup/american/1", "steel", "Single-cab works pickup",
      "#cba34f", "#47616c", { look: "pressed", rimScale: .86, pattern: "split", wheels: "cover", mirrors: "dark" }, {
      addOns: ["bed", "sideSteps"], livery: { band: "thin" },
      parameters: { ...utility.parameters, length: 5.14, width: 1.86, height: 1.92,
        cab: [-0.19, -0.14, 0.92, 1.24], seatZ: [0.4, 0.14], split: -0.14,
        nose: 1.19, belt: 1.22, tail: 1.16, radius: 0.399, tyre: 0.248,
        archFlare: 0.074, clearance: 0.285, trackOffset: 0.075 }
    }),
    cousin("european", "truck/american/2", "steel", "Town parcel truck",
      "#658a78", "#c3974f", { look: "pressed", wheels: "vented", rimScale: .88, pattern: "split" }),
    cousin("middle-east", "sports/american/1", "spoke", "Chrome-nose touring coupe",
      "#ebdcc0", "#705243", { look: "brightSport", pattern: "band", wheels: "dish", contrastRoof: true, spoiler: "lip" }),
    cousin("middle-east", "muscle/american/1", "dish", "Desert boulevard fastback",
      "#c2a077", "#543b37", { look: "wideChrome", pattern: "split", wheels: "wire", contrastRoof: true, rims: "#ead7b3" }),
    cousin("middle-east", "bus/tokyo/1", "steel", "Two-tone district bus",
      "#d5ccae", "#48736c", { look: "bright", wheels: "dish", pattern: "band" }, { addOns: ["destinationBoard"] }),
    cousin("middle-east", "truck/american/2", "steel", "Chrome-front parcel truck",
      "#d7c39c", "#406460", { look: "wideChrome", wheels: "steel", pattern: "band", bumper: "chrome" }, { addOns: ["barnDoors"] })
  ];
}
