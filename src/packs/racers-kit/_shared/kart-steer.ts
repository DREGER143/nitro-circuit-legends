import { type Assembly, type V, steel, ivory, rubber } from "./modeling";

export function kartSteer(a: Assembly, hands: readonly [number, number, number], near: boolean, flatTop = false) {
  const [handX, handY, handZ] = hands,
    p = a.fixed;
  const tilt = 0.6,
    palmRise = 0.098,
    center: V = [0, handY - palmRise * Math.cos(tilt), handZ - palmRise * Math.sin(tilt)];
  const steering = a.part("steer", center);
  steering.node.rotation.x = tilt;
  p.rod([0, center[1] - 0.31 * Math.sin(tilt), center[2] + 0.31 * Math.cos(tilt)], center, 0.026, steel, near ? 8 : 4);
  const rim = Math.hypot(handX, palmRise),
    n = near ? 18 : 10;
  const gripAngle = Math.atan2(palmRise, handX);
  // The bumper kart closes its rim straight across the two palm positions.
  const start = Math.PI - gripAngle, sweep = Math.PI + 2 * gripAngle;
  const rings = Array.from({ length: n + 1 }, (_, i) => {
    const angle = flatTop ? start + (i % n) * sweep / (n - 1) : (i * 2 * Math.PI) / n;
    return Array.from({ length: near ? 6 : 3 }, (_, j) => {
      const t = (j * 2 * Math.PI) / (near ? 6 : 3),
        rr = rim + 0.019 * Math.cos(t);
      return [Math.cos(angle) * rr, Math.sin(angle) * rr, 0.019 * Math.sin(t)] as V;
    });
  });
  steering.shell(
    rings.map((ring) => ring.reverse()),
    (i) => (near && i === Math.floor(n / 4) ? ivory : rubber),
    false,
  );
  for (const s of [1, -1]) {
    a.socket(s === 1 ? "handL" : "handR", [s * handX, palmRise, 0], steering);
    if (near) steering.rod([0, 0, 0], [s * rim * 0.94, 0.021, 0], 0.014, steel);
    else {
      const spoke: V[] = [
        [0, -0.016, 0],
        [s * rim, 0.019, 0],
        [0, 0.015, 0],
      ];
      steering.face(s === 1 ? spoke.reverse() : spoke, steel);
    }
  }
  if (near) steering.rod([0, 0, 0], [0, -rim * 0.95, 0], 0.016, steel);
}
