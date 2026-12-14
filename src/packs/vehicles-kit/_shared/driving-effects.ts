// Pool tyre smoke, skid marks, respray mist, landing dust and collision sparks.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  Mesh,
  type MeshBasicMaterial,
  type Scene,
} from "three";
/** Wheel contacts, motion and one-shot events supplied by the driving simulation. */
interface EffectVehicle {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly hx: number;
  readonly hz: number;
  readonly vx: number;
  readonly vz: number;
  readonly planarSpeed: number;
  readonly grounded: boolean;
  readonly drifting: boolean;
  readonly slipSpeed: number;
  readonly driftIntensity: number;
  readonly braking: boolean;
  readonly reversing: boolean;
  readonly impactSeq: number;
  readonly impactSpeed: number;
  readonly impactX: number;
  readonly impactZ: number;
  readonly landSeq: number;
  readonly landSpeed: number;
  readonly spec: { readonly wx: number; readonly wz: number };
}

interface EffectMaterials {
  haze(color: number, opacity: number): MeshBasicMaterial;
  glow(color: number): MeshBasicMaterial;
}

interface EffectStyle {
  smoke: number;
  dust: number;
  skid: number;
  spark: number;
  /** Direction of travel along local Z. Kit models face +Z. */
  forwardSign: 1 | -1;
  /** Add any vertex attributes required by the supplied materials in place. */
  prepare(geometry: BufferGeometry): void;
}

const flatSurface = () => 0;

const SKID_SEGMENTS = 256;
const SMOKE_PUFFS = 22;
const SPARKS = 16;
const RANGE = 90;

interface Emitter {
  lx: number;
  lz: number;
  rx: number;
  rz: number;
  laid: boolean;
  impactSeq: number;
  landSeq: number;
  smokeClock: number;
}

export class DrivingEffects {
  private readonly group = new Group();
  private readonly skidPositions = new Float32Array(SKID_SEGMENTS * 12);
  private readonly skidAttribute: BufferAttribute;
  private readonly skidGeometry = new BufferGeometry();
  private readonly skidMaterial: MeshBasicMaterial;
  private skidNext = 0;

  private readonly puffGeometry = new IcosahedronGeometry(0.5, 0);
  private readonly puffs: Mesh[] = [];
  private readonly puffMaterials: MeshBasicMaterial[] = [];
  private readonly puffLife = new Float32Array(SMOKE_PUFFS);
  private readonly puffSpan = new Float32Array(SMOKE_PUFFS);
  private readonly puffVelocity = new Float32Array(SMOKE_PUFFS * 3);
  private readonly puffSize = new Float32Array(SMOKE_PUFFS);
  private puffNext = 0;

  private readonly sparkGeometry = new BoxGeometry(0.09, 0.09, 0.22);
  private readonly sparks: Mesh[] = [];
  private readonly sparkLife = new Float32Array(SPARKS);
  private readonly sparkVelocity = new Float32Array(SPARKS * 3);
  private sparkNext = 0;

  private readonly emitters = new Map<number, Emitter>();
  private lastTime = 0;
  private surfaceAt: (x: number, z: number) => number = flatSurface;
  private seed = 12345;

  constructor(scene: Scene, materials: EffectMaterials, private readonly style: EffectStyle) {
    style.prepare(this.puffGeometry);
    style.prepare(this.sparkGeometry);
    // Skid marks: a ring of flat quads on the road, oldest overwritten first.
    this.skidAttribute = new BufferAttribute(this.skidPositions, 3);
    this.skidAttribute.setUsage(DynamicDrawUsage);
    this.skidGeometry.setAttribute("position", this.skidAttribute);
    const normals = new Float32Array(SKID_SEGMENTS * 12);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    this.skidGeometry.setAttribute("normal", new BufferAttribute(normals, 3));
    const indices = new Uint16Array(SKID_SEGMENTS * 6);
    for (let i = 0; i < SKID_SEGMENTS; i++) indices.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    this.skidGeometry.setIndex(new BufferAttribute(indices, 1));
    style.prepare(this.skidGeometry);
    this.skidMaterial = materials.haze(style.skid, 0.5);
    const skids = new Mesh(this.skidGeometry, this.skidMaterial);
    skids.frustumCulled = false;
    skids.renderOrder = 1;
    this.group.add(skids);

    for (let i = 0; i < SMOKE_PUFFS; i++) {
      const material = materials.haze(this.style.smoke, 0);
      const puff = new Mesh(this.puffGeometry, material);
      puff.visible = false;
      puff.renderOrder = 2;
      this.puffs.push(puff);
      this.puffMaterials.push(material);
      this.group.add(puff);
    }
    const sparkMaterial = materials.glow(style.spark);
    for (let i = 0; i < SPARKS; i++) {
      const spark = new Mesh(this.sparkGeometry, sparkMaterial);
      spark.visible = false;
      this.sparks.push(spark);
      this.group.add(spark);
    }
    scene.add(this.group);
  }

  private random(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** Clear pooled marks and particles when switching to a new ground surface. */
  resetSurface(heightAt: (x: number, z: number) => number = flatSurface): void {
    this.surfaceAt = heightAt;
    this.skidPositions.fill(0);
    this.skidAttribute.needsUpdate = true;
    this.emitters.clear();
    for (const puff of this.puffs) puff.visible = false;
    for (const spark of this.sparks) spark.visible = false;
    this.puffLife.fill(0);
    this.sparkLife.fill(0);
  }

  private puff(x: number, y: number, z: number, vx: number, vz: number, size: number, span: number, hex: number): void {
    const i = this.puffNext;
    this.puffNext = (i + 1) % SMOKE_PUFFS;
    const mesh = this.puffs[i];
    mesh.visible = true;
    mesh.position.set(x, y, z);
    mesh.rotation.set(this.random() * 3, this.random() * 3, 0);
    this.puffMaterials[i].color.setHex(hex);
    this.puffLife[i] = span;
    this.puffSpan[i] = span;
    this.puffSize[i] = size;
    this.puffVelocity[i * 3] = vx;
    this.puffVelocity[i * 3 + 1] = 0.7 + this.random() * 0.6;
    this.puffVelocity[i * 3 + 2] = vz;
  }

  /** A short spray from either side of the bay leaves the repainted car visible between the jets. */
  respray(v: EffectVehicle, paint: string): void {
    const tint = Number.parseInt(paint.slice(1), 16);
    const fx = this.style.forwardSign * Math.sin(v.yaw), fz = this.style.forwardSign * Math.cos(v.yaw);
    const rx = -fz, rz = fx;
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
      const along = (i / 2 - 1) * v.hz, across = side * (v.hx + 0.55);
      this.puff(v.x + fx * along + rx * across, v.y + 0.55 + this.random() * 0.5,
        v.z + fz * along + rz * across, -side * rx * 0.8, -side * rz * 0.8,
        1.35, 0.8 + this.random() * 0.45, tint);
    }
  }

  private spark(x: number, y: number, z: number, speed: number): void {
    const i = this.sparkNext;
    this.sparkNext = (i + 1) % SPARKS;
    const mesh = this.sparks[i];
    mesh.visible = true;
    mesh.position.set(x, y, z);
    const angle = this.random() * Math.PI * 2, push = 2 + this.random() * Math.min(9, speed * 0.6);
    this.sparkVelocity[i * 3] = Math.cos(angle) * push;
    this.sparkVelocity[i * 3 + 1] = 2 + this.random() * 4;
    this.sparkVelocity[i * 3 + 2] = Math.sin(angle) * push;
    mesh.rotation.set(0, -angle + Math.PI / 2, 0);
    this.sparkLife[i] = 0.3 + this.random() * 0.25;
  }

  private laySkid(ax: number, az: number, bx: number, bz: number, y: number): void {
    const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
    if (length < 1e-3) return;
    const nx = (-dz / length) * 0.12, nz = (dx / length) * 0.12;
    const o = this.skidNext * 12, p = this.skidPositions;
    this.skidNext = (this.skidNext + 1) % SKID_SEGMENTS;
    p[o] = ax - nx;
    p[o + 1] = y;
    p[o + 2] = az - nz;
    p[o + 3] = ax + nx;
    p[o + 4] = y;
    p[o + 5] = az + nz;
    p[o + 6] = bx - nx;
    p[o + 7] = y;
    p[o + 8] = bz - nz;
    p[o + 9] = bx + nx;
    p[o + 10] = y;
    p[o + 11] = bz + nz;
    this.skidAttribute.needsUpdate = true;
  }

  private emit(v: EffectVehicle, activeVehicle: EffectVehicle | null, focusX: number, focusZ: number, dt: number): void {
    const near = Math.abs(v.x - focusX) < RANGE && Math.abs(v.z - focusZ) < RANGE;
    let e = this.emitters.get(v.id);
    if (!e) {
      if (!near) return;
      e = { lx: 0, lz: 0, rx: 0, rz: 0, laid: false, impactSeq: v.impactSeq, landSeq: v.landSeq, smokeClock: 0 };
      this.emitters.set(v.id, e);
    }
    const speed = v.planarSpeed;
    const sliding = near && v.grounded && ((v.drifting && v.slipSpeed > 2.8 && speed > 5) || (v.braking && !v.reversing && speed > 13));
    if (sliding) {
      const fx = this.style.forwardSign * Math.sin(v.yaw), fz = this.style.forwardSign * Math.cos(v.yaw);
      const rx = -fz, rz = fx;
      const back = v.spec.wz, side = v.spec.wx;
      const lx = v.x - fx * back - rx * side, lz = v.z - fz * back - rz * side;
      const rrx = v.x - fx * back + rx * side, rrz = v.z - fz * back + rz * side;
      const moved = Math.hypot(lx - e.lx, lz - e.lz);
      if (!e.laid || moved > 4) {
        e.lx = lx;
        e.lz = lz;
        e.rx = rrx;
        e.rz = rrz;
        e.laid = true;
      } else if (moved > 0.4) {
        const y = v.y + 0.03;
        this.laySkid(e.lx, e.lz, lx, lz, y + this.surfaceAt(lx, lz));
        if (side > 0.05) this.laySkid(e.rx, e.rz, rrx, rrz, y + this.surfaceAt(rrx, rrz));
        e.lx = lx;
        e.lz = lz;
        e.rx = rrx;
        e.rz = rrz;
      }
      e.smokeClock -= dt;
      if (e.smokeClock <= 0 && (v === activeVehicle || v.slipSpeed > 5)) {
        e.smokeClock = v === activeVehicle ? 0.045 : 0.12;
        const left = this.random() < 0.5;
        this.puff(left ? lx : rrx, v.y + 0.25, left ? lz : rrz, v.vx * 0.25 + (this.random() - 0.5), v.vz * 0.25 + (this.random() - 0.5),
          0.42 + v.driftIntensity * 0.5, 0.5 + this.random() * 0.3, this.style.smoke);
      }
    } else e.laid = false;

    if (v.impactSeq !== e.impactSeq) {
      e.impactSeq = v.impactSeq;
      if (near && v.impactSpeed > 3.5) {
        const count = Math.min(10, 3 + Math.floor(v.impactSpeed * 0.5));
        for (let i = 0; i < count; i++) this.spark(v.impactX, v.y + 0.45 + this.random() * 0.4, v.impactZ, v.impactSpeed);
      }
    }
    if (v.landSeq !== e.landSeq) {
      e.landSeq = v.landSeq;
      if (near) for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        this.puff(v.x + Math.cos(angle) * 1.1, v.y + 0.2, v.z + Math.sin(angle) * 1.1, Math.cos(angle) * 2.2 + v.vx * 0.2, Math.sin(angle) * 2.2 + v.vz * 0.2,
          0.7 + Math.min(0.8, v.landSpeed * 0.08), 0.6, this.style.dust);
      }
    }
  }

  sync(time: number, vehicles: readonly EffectVehicle[], activeVehicle: EffectVehicle | null, focusX: number, focusZ: number): void {
    const dt = Math.min(0.1, Math.max(0, time - this.lastTime));
    this.lastTime = time;
    for (const car of vehicles) this.emit(car, activeVehicle, focusX, focusZ, dt);
    for (let i = 0; i < SMOKE_PUFFS; i++) {
      if (this.puffLife[i] <= 0) continue;
      this.puffLife[i] -= dt;
      const mesh = this.puffs[i];
      if (this.puffLife[i] <= 0) {
        mesh.visible = false;
        continue;
      }
      const age = 1 - this.puffLife[i] / this.puffSpan[i];
      mesh.position.x += this.puffVelocity[i * 3] * dt;
      mesh.position.y += this.puffVelocity[i * 3 + 1] * dt;
      mesh.position.z += this.puffVelocity[i * 3 + 2] * dt;
      mesh.scale.setScalar(this.puffSize[i] * (0.55 + age * 1.5));
      this.puffMaterials[i].opacity = 0.34 * (1 - age) * (1 - age);
    }
    for (let i = 0; i < SPARKS; i++) {
      if (this.sparkLife[i] <= 0) continue;
      this.sparkLife[i] -= dt;
      const mesh = this.sparks[i];
      if (this.sparkLife[i] <= 0) {
        mesh.visible = false;
        continue;
      }
      this.sparkVelocity[i * 3 + 1] -= 16 * dt;
      mesh.position.x += this.sparkVelocity[i * 3] * dt;
      mesh.position.y = Math.max(0.05, mesh.position.y + this.sparkVelocity[i * 3 + 1] * dt);
      mesh.position.z += this.sparkVelocity[i * 3 + 2] * dt;
    }
  }

  forget(id: number) {
    this.emitters.delete(id);
  }

  dispose(): void {
    this.resetSurface();
    this.group.removeFromParent();
    this.skidGeometry.dispose();
    this.puffGeometry.dispose();
    this.sparkGeometry.dispose();
  }
}
