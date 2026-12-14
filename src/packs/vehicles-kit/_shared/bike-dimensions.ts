// Resolve the common frame measurements once per two-wheeler build.
import { type Damage, type Lod } from "./design";
import { type Bike } from "./bike-design";
import { Shape, type Vec3 } from "./modeling";
import { BikePiece, neckOf, rod, silver } from "./bike-parts";

export function frameGeometry(
  body: BikePiece,
  fork: BikePiece,
  crank: BikePiece,
  bike: Bike,
  lod: Lod,
  damage: Damage,
  trim: string
) {
  const metal = bike.style === "tokyo" ? "#65726e" : silver;
  const near = lod === "near",
    far = lod === "far",
    diamond = bike.body === "diamond",
    scooter = bike.body === "stepThrough";
  const a = bike.wheelBase / 2,
    r = bike.wheelRadius,
    neck = neckOf(bike);
  const [, sy, sz] = bike.saddle,
    [gx, gy, gz] = bike.grip;
  const bottom: Vec3 = bike.crank ?? [0, r - 0.015, -0.02];
  const collar: Vec3 = [0, sy - 0.135, sz + 0.024];
  const frameRod = (shape: Shape, p: Vec3, q: Vec3, rad: number, color: string) =>
    bike.compact && lod === "mid"
      ? shape.tube(p,q,rad,rad,3,color,false)
      : rod(shape, p, q, rad, color, lod === "near" && bike.compact ? "mid" : lod);
  return {
    body,
    fork,
    crank,
    bike,
    lod,
    damage,
    trim,
    metal,
    near,
    far,
    diamond,
    scooter,
    a,
    r,
    neck,
    sy,
    sz,
    gx,
    gy,
    gz,
    bottom,
    collar,
    frameRod
  };
}

export type BikeFrameGeometry = ReturnType<typeof frameGeometry>;
