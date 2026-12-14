// Assemble the two-wheeler frame, steering, lighting and luggage.
import { type Damage, type Lod } from "./design";
import { type Bike } from "./bike-design";
import { townBasket, touringBags } from "./cycle-luggage";
import { WHITE, type Vec3 } from "./modeling";
import { BikePiece, dark } from "./bike-parts";
import {
  bicycleDrivetrain,
  stepThroughBody,
  roadsterBody,
  looseSideCover,
  saddleAndCarrier
} from "./bike-chassis";
import { steeringFork, valancedFender } from "./bike-steering";
import { lampGeometry, headlampHousing, headlampCondition, rearBikeLamps } from "./bike-lights";
import { frameGeometry } from "./bike-dimensions";
export { BikePiece, neckOf } from "./bike-parts";
export { cycleWheel } from "./bike-wheel";

export function bikeFrame(
  body: BikePiece,
  fork: BikePiece,
  crank: BikePiece,
  bike: Bike,
  lod: Lod,
  damage: Damage,
  trim: string
) {
  const frame = frameGeometry(body, fork, crank, bike, lod, damage, trim);
  const { diamond, scooter, far, bottom, neck, collar, frameRod, r, a } = frame;
  if (bike.addOns.includes("basket"))
    townBasket(
      fork.lit,
      bike,
      bike.garage && lod === "mid" ? "far" : bike.compact && lod === "near" ? "mid" : lod
    );
  if (bike.addOns.includes("panniers"))
    touringBags(body.lit, bike, bike.compact && lod === "near" ? "mid" : lod);
  if (diamond) {
    frameRod(body.paint, bottom, neck, 0.035, WHITE);
    const crossbar: Vec3 = bike.addOns.includes("basket") ? [0, bottom[1] + 0.085, collar[2]] : collar;
    if (lod === "near") {
      const cuts =
        bike.pattern === "none"
          ? [0, 1]
          : bike.pattern === "split"
            ? [0, 0.52, 1]
            : [0, 0.58, 0.66, 0.76, 0.84, 1];
      const at = (t: number): Vec3 => [
        0,
        crossbar[1] + (neck[1] - crossbar[1]) * t,
        crossbar[2] + (neck[2] - crossbar[2]) * t
      ];
      for (let i = 1; i < cuts.length; i++)
        frameRod(i % 2 ? body.paint : body.trim, at(cuts[i - 1]), at(cuts[i]), 0.028, WHITE);
    } else frameRod(bike.pattern === "none" ? body.paint : body.trim, crossbar, neck, 0.028, WHITE);
    frameRod(body.paint, bottom, collar, 0.033, WHITE);
    for (const side of far ? [0] : [-1, 1]) {
      const axle: Vec3 = [side * 0.06, r, -a];
      frameRod(body.lit, collar, axle, 0.017, dark);
      frameRod(body.lit, bottom, axle, 0.02, dark);
    }
    if (!far) {
      bicycleDrivetrain(frame);
    } else if (damage === "dented" && bike.addOns.includes("rearRack")) {
      // The bent rack trails to one side of the rear wheel.
      body.lit.quad([-.09,2*r+.068,-a+.21], [.09,2*r+.068,-a+.21],
        [.37,2*r-.377,-a-.35], [.17,2*r-.227,-a-.365], [0,r,-a], dark);
    }
  } else if (scooter) {
    stepThroughBody(frame);
  } else {
    // A steel cradle around the engine, crowned by a tapered tank.
    roadsterBody(frame);
  }
  looseSideCover(frame);
  saddleAndCarrier(frame);
  // The complete front assembly turns about the steering head.
  steeringFork(frame);
  valancedFender(frame);
  const lamp = lampGeometry(frame);
  headlampHousing(lamp);
  headlampCondition(lamp);
  rearBikeLamps(lamp);
}

// Rear luggage lifts off as one rigid part, with the mounting brackets and working latch.
export function luggageCase(piece: BikePiece, bike: Bike, lod: Lod, damage: Damage) {
  const z = (bike.pillion ?? bike.saddle)[2] - 0.353,
    low = bike.saddle[1] + 0.053;
  const high = low + (damage === "wrecked" ? 0.192 : 0.285);
  piece.paint.taper(0, z, 0.39, 0.309, low, 0, z - 0.015, 0.446, 0.36, high, WHITE, lod === "far");
  if (lod === "far") return;
  piece.lit.box(0, high - 0.085, z - 0.011, 0.44, 0.021, 0.359, "#42494f", true);
  piece.lit.box(0, high - 0.052, z - 0.196, 0.073, 0.076, 0.018, "#58645f");
  for (const x of [-0.105, 0.105]) {
    piece.lit.box(x, low - 0.018, z + 0.079, 0.024, 0.031, 0.395, "#647069");
    piece.lit.box(x, low - 0.055, z + 0.25, 0.026, 0.06, 0.036, dark);
  }
}
