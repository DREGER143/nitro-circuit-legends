// The measured shape of every class and variant, from `classes.json` (the cars stream's manifest fragment).
import type { CarClass } from "../seams/ids";
import type { CarSpec, Vec3 } from "../seams/cars";
import data from "./classes.json";
import { carVariants } from "./variant-ids";
export { carVariants } from "./variant-ids";

interface VariantRecord {
  label: string;
  vehicle?: string;
  length: number;
  width: number;
  height: number;
  wheelbase?: number;
  track?: number;
  wheelRadius?: number;
  hoverHeight?: number;
  seat: number[];
  /** The left hand's grip; the right is its mirror in x. */
  hands: number[];
  /** Measured on the model: the left exhaust (mirrored when x > 0.05; a regular car has one, on its own side) and
   * the left rear spark point (mirrored). */
  exhaust?: number[];
  spark?: number[];
}
interface ClassRecord {
  label: string;
  description: string;
  grip: "wheel" | "stick";
  chase: { height: number; distance: number; lookAhead: number };
  variants: Record<string, VariantRecord>;
}

const classes = data.classes as unknown as Record<CarClass, ClassRecord>;
/** Specs are cached because the renderer reads them every frame. */
const specs: Record<string, Map<string, CarSpec>> = {};
for (const kind of Object.keys(classes)) specs[kind] = new Map();

export function defaultVariant(kind: CarClass): string {
  return carVariants(kind)[0];
}

/** A variant id from an id or core's index; unknown gives the class default. */
export function variantId(kind: CarClass, variant: string | number): string {
  const list = carVariants(kind);
  if (typeof variant === "number") return list[variant] ?? list[0];
  return list.includes(variant) ? variant : list[0];
}

/** The vehicles-kit variant a `regular` variant is built from. */
export function vehicleOf(variant: string): string | undefined {
  return classes.regular.variants[variant]?.vehicle;
}

export function classInfo(kind: CarClass): Pick<ClassRecord, "label" | "description" | "grip"> {
  const { label, description, grip } = classes[kind];
  return { label, description, grip };
}

export function carSpec(kind: CarClass, variant: string | number): CarSpec {
  const record = classes[kind];
  const id = variantId(kind, variant);
  const hit = specs[kind].get(id);
  if (hit) return hit;
  const v = record.variants[id];
  const hover = v.hoverHeight ?? 0;
  const seat = v.seat as unknown as Vec3;
  const [hx, hy, hz] = v.hands;
  const halfLength = Math.max(0, (v.length - v.width) / 2);
  const rear = -v.length / 2;
  const mirror = (p: number[]): Vec3[] => (Math.abs(p[0]) > 0.05 && kind !== "regular" ? [[p[0], p[1], p[2]], [-p[0], p[1], p[2]]] : [[p[0], p[1], p[2]]]);
  const exhausts: Vec3[] = mirror(v.exhaust ?? [0.2, 0.35, rear + 0.08]);
  const spark = v.spark ?? [(v.track ?? v.width * 0.8) / 2, hover + 0.02, -(v.wheelbase ?? 1) / 2];
  const sparkPoints: Vec3[] = [[spark[0], spark[1], spark[2]], [-spark[0], spark[1], spark[2]]];
  const spec: CarSpec = {
    class: kind,
    variant: id,
    label: v.label,
    length: v.length,
    width: v.width,
    height: v.height,
    wheelbase: v.wheelbase ?? 0,
    track: v.track ?? 0,
    wheelRadius: v.wheelRadius ?? 0,
    hoverHeight: hover,
    collider: { center: [0, hover + Math.min(v.height, 1) / 2, 0], halfLength, radius: v.width / 2 },
    seat,
    hands: { left: [seat[0] + hx, hy, hz], right: [seat[0] - hx, hy, hz] },
    grip: record.grip,
    eye: [seat[0], seat[1] + 0.78, seat[2] + 0.08],
    chase: record.chase,
    exhausts,
    sparkPoints,
  };
  specs[kind].set(id, spec);
  return spec;
}
