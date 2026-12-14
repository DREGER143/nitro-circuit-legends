// Column order for compact measured rows. Literal types keep the public catalogue discriminated.
type Vec = readonly [number, number, number];
type Quat = readonly [number, number, number, number];
const upright = [0, 0, 0, 1] as const;
export function placed(position: Vec, quaternion: Quat = upright) {
  return { position, quaternion } as const;
}
export function flare(position: Vec, facing: Vec, size: number) {
  return { position, facing, size } as const;
}
export function axle<const N extends string>(name: N, position: Vec, steers: boolean, driven: boolean) {
  return { name, position, steers, driven } as const;
}
export function door<const N extends string, const K extends string>(
  name: N, kind: K, seats: readonly number[], open: number, hinge: Vec
) {
  return { name, kind, seats, open, hinge } as const;
}
export function opening<const K extends string, const D extends string | null>(
  kind: K, corners: readonly [Vec, Vec, Vec, Vec], door: D
) {
  return { kind, corners, door } as const;
}
export function seat<const D extends string | null>(hips: ReturnType<typeof placed>, door: D, entry: ReturnType<typeof placed>) {
  return { hips, door, entry } as const;
}
export function box(centre: Vec, halfExtents: Vec) {
  return { centre, halfExtents } as const;
}
export function counts(intact: number, dented: number, wrecked: number) {
  return { intact, dented, wrecked } as const;
}
