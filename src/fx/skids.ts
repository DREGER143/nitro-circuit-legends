// Skid marks: a drift leaves dark tyre marks on the road that stay for the race (a ring buffer, one draw call, on
// the set's blended material); a hover craft leaves a dark scorch tinted with its seat colour instead.
//
// The marks lie flat on the road along each rear tyre's path. They are laid from the frame's own pose (core's
// position and attitude follow the road's grade and bank), never from the drawn car, whose root also carries the
// body's lean, hop and a hit's ride. Each segment spans across the tyre's path in the road's plane (the road's normal
// crossed with the path), so a sideways car still draws a thin strip, not a slab. A soft edge comes from two
// overlapping layers: a narrow core over a wider, fainter band. A new slide, a hop, a stop or a jump starts a new
// mark: two separate slides are never bridged.
import { BufferAttribute, BufferGeometry, Color, Mesh, Quaternion, Vector3, type Material } from "three";
import type { CarsFrame, CarsRacer, CarView } from "../seams/cars";
import { seatColor } from "../seams/cars";
import { carSpec } from "../cars/specs";

const _p = new Vector3();
const _n = new Vector3();
const _l = new Vector3();
const _f = new Vector3();
const _d = new Vector3();
const _a = new Vector3();
const _q = new Quaternion();
const _c = new Color();
/** Lift above the road along its normal (metres): above the road's own paint and the few centimetres between the
 * drawn road and the simulation's smooth surface over a crest, below anything standing on it. */
const LIFT = 0.03;
/** Shortest step between two points of a mark, and the longest gap in time before a mark starts again. */
const STEP = 0.2;
const GAP = 0.1;
/** The inner layer's width as a share of the band's. */
const CORE = 0.5;
/** A craft's scorch: its seat colour, darkened (parsed once). */
const SCORCH = Array.from({ length: 8 }, (_, i) => new Color(seatColor(i)).multiplyScalar(0.5).addScalar(0.1));
/** Values per tyre in `trail`: the last point (x, y, z), its race time, and whether a mark is running. */
const TRAIL = 5;

export class SkidMarks {
  readonly mesh: Mesh;
  private readonly position: Float32Array;
  private readonly color: Float32Array;
  private readonly geometry: BufferGeometry;
  private next = 0;
  private filled = 0;
  private lastTime = -Infinity;
  private readonly trail = new Float64Array(8 * 2 * TRAIL);

  /** `capacity` is in quads: each segment of a mark takes two (the band and its core). */
  constructor(private readonly capacity: number, material: Material, private readonly cars: Pick<CarView, "root">) {
    const geometry = new BufferGeometry();
    this.position = new Float32Array(capacity * 12);
    this.color = new Float32Array(capacity * 12);
    const normal = new Float32Array(capacity * 12);
    for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
    const index = new Uint32Array(capacity * 6);
    for (let i = 0; i < capacity; i++) {
      const o = i * 6, v = i * 4;
      index[o] = v; index[o + 1] = v + 1; index[o + 2] = v + 2; index[o + 3] = v; index[o + 4] = v + 2; index[o + 5] = v + 3;
    }
    geometry.setAttribute("position", new BufferAttribute(this.position, 3));
    geometry.setAttribute("normal", new BufferAttribute(normal, 3));
    geometry.setAttribute("color", new BufferAttribute(this.color, 3));
    geometry.setIndex(new BufferAttribute(index, 1));
    // Hidden until the first mark (an empty draw makes WebGPU warn); a warm-up draws one zero-size quad.
    geometry.setDrawRange(0, 6);
    this.geometry = geometry;
    this.mesh = new Mesh(geometry, material);
    this.mesh.visible = false;
    this.mesh.name = "fx-skids";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  /** Lays marks for this frame; a new race (the clock going back) clears them. */
  update(frame: CarsFrame): void {
    if (frame.time < this.lastTime - 1) this.clear();
    this.lastTime = frame.time;
    let wrote = 0;
    for (let i = 0; i < frame.racers.length; i++) wrote += this.racer(frame.racers[i], frame.time);
    if (!wrote) return;
    const pos = this.geometry.attributes.position as BufferAttribute;
    const col = this.geometry.attributes.color as BufferAttribute;
    pos.clearUpdateRanges();
    col.clearUpdateRanges();
    pos.addUpdateRange(0, this.filled * 12);
    col.addUpdateRange(0, this.filled * 12);
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.geometry.setDrawRange(0, this.filled * 6);
    this.mesh.visible = true;
  }

  private racer(r: CarsRacer, time: number): number {
    const slot = (r.seat % 8) * 2;
    const tr = this.trail;
    const scifi = r.class === "scifi";
    const marking = this.cars.root(r.seat) !== null && r.present !== false && !r.airborne && !r.out && !r.recovering && r.spin === 0
      && r.drift.dir !== 0 && Math.abs(r.speed) > 4;
    if (!marking) {
      tr[slot * TRAIL + 4] = 0;
      tr[(slot + 1) * TRAIL + 4] = 0;
      return 0;
    }
    const spec = carSpec(r.class, r.variant);
    // The road under the car, from the frame's pose: its normal, the car's left and nose in the road's plane.
    _q.set(r.rotation[0], r.rotation[1], r.rotation[2], r.rotation[3]);
    _n.set(0, 1, 0).applyQuaternion(_q);
    _l.set(1, 0, 0).applyQuaternion(_q);
    _f.set(0, 0, 1).applyQuaternion(_q);
    const width = scifi ? 0.26 : r.class === "regular" ? 0.22 : 0.18;
    if (scifi) _c.copy(SCORCH[r.seat % 8]);
    else _c.setRGB(0.12, 0.12, 0.13);
    // The longest step one frame can make at this speed; anything longer is a jump in the data, not a slide.
    const reach = Math.abs(r.speed) * GAP + 0.5;
    let wrote = 0;
    for (let k = 0; k < 2; k++) {
      const point = spec.sparkPoints[k];
      // A craft scorches under its hull's rear corners, a little inboard.
      _p.set(r.position[0], r.position[1], r.position[2])
        .addScaledVector(_l, point[0] * (scifi ? 0.7 : 1))
        .addScaledVector(_f, point[2])
        .addScaledVector(_n, LIFT);
      const t = (slot + k) * TRAIL;
      if (tr[t + 4] && time - tr[t + 3] <= GAP) {
        _d.set(_p.x - tr[t], _p.y - tr[t + 1], _p.z - tr[t + 2]);
        const length = _d.length();
        if (length < STEP) continue;
        if (length <= reach) {
          // Across the path, in the road's plane.
          _a.crossVectors(_n, _d).normalize();
          this.segment(tr[t], tr[t + 1], tr[t + 2], _p.x, _p.y, _p.z, width * 0.5, 0.55);
          this.segment(tr[t], tr[t + 1], tr[t + 2], _p.x, _p.y, _p.z, width * 0.5 * CORE, 1);
          wrote += 2;
        }
      }
      tr[t] = _p.x; tr[t + 1] = _p.y; tr[t + 2] = _p.z; tr[t + 3] = time; tr[t + 4] = 1;
    }
    return wrote;
  }

  /** One quad from a to b, `half` wide on each side along `_a`, its colour scaled by `shade` (the band is lighter). */
  private segment(ax: number, ay: number, az: number, bx: number, by: number, bz: number, half: number, shade: number): void {
    const sx = _a.x * half, sy = _a.y * half, sz = _a.z * half;
    const o = this.next * 12;
    const p = this.position;
    p[o] = ax + sx; p[o + 1] = ay + sy; p[o + 2] = az + sz;
    p[o + 3] = ax - sx; p[o + 4] = ay - sy; p[o + 5] = az - sz;
    p[o + 6] = bx - sx; p[o + 7] = by - sy; p[o + 8] = bz - sz;
    p[o + 9] = bx + sx; p[o + 10] = by + sy; p[o + 11] = bz + sz;
    const c = this.color;
    // The band is a little lighter than the core (nearer the road's own grey), so the mark's edge is soft.
    const r = 1 - (1 - _c.r) * shade, g = 1 - (1 - _c.g) * shade, b = 1 - (1 - _c.b) * shade;
    for (let k = 0; k < 4; k++) { c[o + k * 3] = r; c[o + k * 3 + 1] = g; c[o + k * 3 + 2] = b; }
    this.next = (this.next + 1) % this.capacity;
    this.filled = Math.min(this.capacity, this.filled + 1);
  }

  clear(): void {
    this.next = 0;
    this.filled = 0;
    this.trail.fill(0);
    this.geometry.setDrawRange(0, 6);
    this.mesh.visible = false;
  }

  get triangles(): number {
    return this.filled * 2;
  }

  dispose(): void {
    this.geometry.dispose();
    this.mesh.removeFromParent();
  }
}
