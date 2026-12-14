import { daylightLenses } from "./lamps";
// Place traffic in reusable surface and lens instances and advance their signals from the game clock.
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  Vector3
} from "three";
import { create as car } from "../vehicle-car";
import { create as freight } from "../road-freight";
import { create as cycle } from "../vehicle-two-wheeler";
import { vehicleInfo, vehicleParameters, configuredStreetPaint, paintHex, applyVehicleConfig, type VehicleAppearance, type VehicleConfig } from "./lookup";
import { channels, lampGain, lampBits, lampColor, lampPhase, type LampState } from "./lamps";
import { type Damage, type Lamp } from "./design";
import type { StreetShadows } from "./street-shadows";
import { coveredMaterial, fleetSurface } from "./fleet-glass";
import { UniformPaint } from "./uniform-paint";
import { fleetInstances } from "./fleet-instances";
import { ParkedBatch } from "./parked-batch";
import { burnt } from "./collision-finish";
import type { VehicleLoader } from "./handle";

type DrawPair = Pick<Bucket, "lit" | "paint">;
export type RecycleDraw = (mesh: InstancedMesh, placeholder: BufferGeometry) => void;

type Band = "mid" | "far";
interface Face {
  local: Matrix4;
  channel: number;
  fixed?: Color;
  shade: number;
}
interface Bucket {
  shapeKey: string;
  group: string;
  id: string;
  damage: Damage;
  lit: InstancedMesh;
  paint: InstancedMesh;
  faces: Face[];
  daylight: boolean;
  occupied: boolean;
  count: number;
  triangles: number;
  wreck: boolean;
  singlePaint?: UniformPaint;
  commonTint: number;
  factoryPaint: string;
  configuredPaint?: string;
  dispose: () => void;
}
const charred = new Color(burnt);
const clockedSignals = (1 << 3) | (1 << 4) | (1 << 6);
function hexValue(hex: string) {
  let value = 0;
  for (let i = 1; i < 7; i++) {
    const color = hex.charCodeAt(i);
    value = value * 16 + (color < 58 ? color - 48 : (color | 32) - 87);
  }
  return value;
}
// Each lens triangle is an affine instance of the same white, unlit triangle. All circuits of a shell
// share one draw, yet a red brake and white reverse can switch independently on adjacent vehicles.
// This uses ordinary instance matrices/colours in both WebGL and WebGPU.
function lensFaces(mesh: Mesh) {
  const faces: Face[] = [],
    geometry = mesh.geometry,
    position = geometry.attributes.position;
  const ranges = geometry.userData.lampRanges as Partial<Record<Lamp, [number, number]>>;
  const origin = new Vector3(),
    firstEdge = new Vector3(),
    secondEdge = new Vector3(),
    normal = new Vector3();
  const circuits = new Int8Array(position.count / 3).fill(-1);
  for (const [name, [start, length]] of Object.entries(ranges)) {
    circuits.fill(channels.indexOf(name as Lamp), start / 3, (start + length) / 3);
  }
  for (let i = 0; i < position.count; i += 3) {
    origin.fromBufferAttribute(position, i);
    firstEdge.fromBufferAttribute(position, i + 1).sub(origin);
    secondEdge.fromBufferAttribute(position, i + 2).sub(origin);
    normal.crossVectors(firstEdge, secondEdge).normalize();
    faces.push({
      channel: circuits[i / 3],
      shade: geometry.userData.lampShades?.[i/3] ?? 1,
      fixed: circuits[i / 3] < 0 ? new Color().fromBufferAttribute(geometry.attributes.color, i) : undefined,
      local: new Matrix4().makeBasis(firstEdge, secondEdge, normal).setPosition(origin)
    });
  }
  return faces;
}
export class VehicleFleet {
  readonly object = new Group();
  readonly stats = { drawCalls: 0, triangles: 0, shown: 0 };
  private readonly defaults = new Map<string, Bucket>();
  private readonly warmDraws: DrawPair[] = [];
  private readonly buckets = new Map<string, Bucket>();
  private readonly parked?: ParkedBatch;
  private readonly covered: MeshStandardMaterial;
  private readonly firstParked: number;
  private readonly membership: (Bucket | undefined)[];
  private readonly matrices: Float32Array;
  private readonly colors: Uint32Array;
  private readonly flags: Uint8Array;
  private readonly coverage: Float32Array;
  private readonly world = new Matrix4();
  private readonly faceWorld = new Matrix4();
  private readonly tint = new Color();
  private readonly lampMaterial: MeshBasicMaterial;
  private lamps: InstancedMesh;
  private lensCount = 0;
  private readonly unit = new BufferGeometry();
  private changed = true;
  private phase = -1;
  constructor(
    readonly capacity: number,
    private readonly litMaterial: MeshStandardMaterial,
    unlitMaterial: MeshBasicMaterial,
    private readonly loader?: VehicleLoader,
    private readonly gameSeconds: () => number = () => performance.now() * 0.001,
    parkedSlots = 0,
    private readonly castShadow = true,
    private readonly config: VehicleConfig = {},
    private readonly combineMovingPaint = false,
    private readonly retire?: (object: Object3D) => void,
    private readonly recycle?: RecycleDraw
  ) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) throw new RangeError("Invalid fleet capacity");
    if (!Number.isSafeInteger(parkedSlots) || parkedSlots < 0 || parkedSlots > capacity) throw new RangeError("Invalid parked slot count");
    this.covered = coveredMaterial(litMaterial);
    this.firstParked = capacity - parkedSlots;
    this.membership = Array(capacity).fill(undefined);
    this.matrices = new Float32Array(16 * capacity);
    this.colors = new Uint32Array(capacity);
    this.flags = new Uint8Array(capacity);
    this.coverage = new Float32Array(capacity).fill(1);
    this.unit.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    this.unit.setAttribute("normal", new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    this.unit.setAttribute("color", new Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
    this.lampMaterial = unlitMaterial.clone();
    this.lampMaterial.color.setScalar(lampGain);
    this.lamps = fleetInstances(this.unit, this.lampMaterial, 1, false, true);
    this.object.add(this.lamps);
    if (parkedSlots) {
      this.parked = new ParkedBatch(parkedSlots, 3 * 1200, this.covered);
      this.parked.mesh.castShadow = castShadow;
      this.object.add(this.parked.mesh);
    }
  }
  // Cities typically use a single style. Build only shells that actually enter a slot.
  private bucket(id: string, lod: Band, damage: Damage, look?: VehicleAppearance) {
    const group = id + "/" + lod + "/" + damage;
    const stock = look ? undefined : this.defaults.get(group);
    if (stock) return stock;
    const { variant } = vehicleInfo(id);
    const appearance = look ?? applyVehicleConfig(this.config, { variant: id });
    const parameters = vehicleParameters(variant, lod, damage, appearance);
    const shapeKey = JSON.stringify(parameters);
    const existing = this.buckets.get(shapeKey);
    if (existing !== undefined) {
      if (!look) this.defaults.set(group, existing);
      return existing;
    }
    const create = variant.module === "road-freight" ? freight : variant.module === "vehicle-car" ? car : cycle;
    const instance = this.loader ? this.loader.spawn(variant.module, parameters) : create({ parameters });
    const geometry = (name: string) => (instance.object.getObjectByName(name) as Mesh).geometry;
    const lampMesh = instance.object.getObjectByName("lamps") as Mesh | undefined;
    const faces = lampMesh ? lensFaces(lampMesh) : [];
    const source = geometry("lit");
    const fixed = fleetSurface(source);
    const paintGeometry = geometry("paint");
    const { lit, paint } = this.warmDraws.pop() ?? {
      lit: fleetInstances(fixed, this.covered, this.capacity, this.castShadow, false),
      paint: fleetInstances(paintGeometry, this.litMaterial, this.capacity, this.castShadow, true)
    };
    lit.geometry = fixed;
    paint.geometry = paintGeometry;
    lit.receiveShadow = paint.receiveShadow = true;
    const vertices = (mesh: InstancedMesh) => mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count;
    const bucket: Bucket = {
      shapeKey, group,
      id, damage, lit, paint, faces, daylight: daylightLenses(variant),
      occupied: false, count: 0, wreck: damage === "wrecked", commonTint: -1,
      singlePaint: this.combineMovingPaint ? new UniformPaint(fixed, paint.geometry) : undefined,
      factoryPaint: variant.paints[0], configuredPaint: configuredStreetPaint(this.config, variant),
      triangles: (vertices(lit) + vertices(paint)) / 3 + faces.length,
      dispose: () => instance.dispose()
    };
    this.buckets.set(shapeKey, bucket);
    if (!look) this.defaults.set(group, bucket);
    this.object.add(lit, paint);
    return bucket;
  }
  private check(slot: number) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= this.capacity)
      throw new RangeError("Invalid fleet slot " + slot);
  }
  place(
    slot: number,
    variant: string,
    lod: Band,
    damage: Damage,
    matrix: Matrix4,
    paint: string | VehicleAppearance,
    lamps: LampState,
    coverage = 1
  ) {
    this.check(slot);
    const alpha = Math.fround(coverage);
    if (alpha !== 1 && slot < this.firstParked) throw new RangeError("Fading needs a combined body slot");
    const look = typeof paint === "object" && paint !== null
      ? applyVehicleConfig(this.config, { ...paint, variant }) : undefined;
    const bucket = this.bucket(variant, lod, damage, look);
    const rawPaint = look ? look.paint : paintHex(paint);
    const color = !look && rawPaint ? bucket.configuredPaint ?? rawPaint : rawPaint;
    const tint = hexValue(color ?? bucket.factoryPaint),
      flags = lampBits(lamps);
    let bodyChanged = this.membership[slot] !== bucket || this.colors[slot] !== tint || this.coverage[slot] !== alpha;
    if (bodyChanged || this.flags[slot] !== flags) this.changed = true;
    const start = slot * 16;
    for (let key = 0; key < 16; key++) {
      const value = Math.fround(matrix.elements[key]);
      if (this.matrices[start + key] !== value) {
        this.changed = true;
        bodyChanged = true;
        this.matrices[start + key] = value;
      }
    }
    if (bodyChanged && slot >= this.firstParked) {
      this.parked!.write(slot - this.firstParked, bucket.singlePaint?.fixed ?? bucket.lit.geometry, bucket.paint.geometry, matrix, bucket.wreck ? charred : this.tint.setHex(tint), alpha);
    }
    this.coverage[slot] = alpha;
    this.lensCount += bucket.faces.length - (this.membership[slot]?.faces.length ?? 0);
    this.membership[slot] = bucket;
    this.colors[slot] = tint;
    this.flags[slot] = flags;
  }
  hide(slot: number) {
    this.check(slot);
    const bucket = this.membership[slot];
    if (bucket) {
      this.lensCount -= bucket.faces.length;
      this.membership[slot] = undefined;
      if (slot >= this.firstParked) this.parked!.hide(slot - this.firstParked);
      this.changed = true;
    }
  }
  private readonly lensTint = new Color();
  private refreshSignals(phase: number) {
    let offset = 0;
    let changed = false;
    for (let slot = 0; slot < this.capacity; slot++) {
      const bucket = this.membership[slot];
      if (!bucket) continue;
      const { faces, daylight } = bucket;
      const bits = this.flags[slot];
      if (bits & clockedSignals) {
        for (let i = 0; i < faces.length; i++) {
          const channel = faces[i].channel;
          if (channel < 0) continue;
          const color = lampColor(channel, bits, phase, daylight);
          if (color === lampColor(channel, bits, this.phase, daylight)) continue;
          this.lamps.setColorAt(offset + i, this.lensTint.copy(color).multiplyScalar(faces[i].shade/lampGain));
          changed = true;
        }
      }
      offset += faces.length;
    }
    if (changed) this.lamps.instanceColor!.needsUpdate = true;
  }
  commit(seconds = this.gameSeconds()) {
    const phase = lampPhase(seconds);
    if (!this.changed) {
      if (phase !== this.phase) this.refreshSignals(phase);
      this.phase = phase;
      return;
    }
    for (const bucket of this.buckets.values()) {
      bucket.count = 0;
      bucket.occupied = false;
    }
    const stats = this.stats;
    stats.drawCalls = 0;
    stats.triangles = 0;
    stats.shown = 0;
    // Reserve for the lenses submitted together, including parked cars and fading shells.
    if (this.lensCount > this.lamps.instanceMatrix.count) {
      const capacity = Math.max(this.lensCount, 2 * this.lamps.instanceMatrix.count);
      const replacement = fleetInstances(this.unit, this.lampMaterial, capacity, false, true);
      this.retire?.(this.lamps);
      this.lamps.removeFromParent();
      this.lamps.dispose();
      this.lamps = replacement;
      this.object.add(this.lamps);
    }
    let lampCount = 0;
    for (let slot = 0; slot < this.capacity; slot++) {
      const bucket = this.membership[slot];
      if (!bucket) continue;
      bucket.occupied = true;
      const bits = this.flags[slot];
      this.world.fromArray(this.matrices, slot * 16);
      if (slot < this.firstParked) {
        const index = bucket.count++;
        const hex = bucket.wreck ? charred.getHex() : this.colors[slot];
        if (index === 0) bucket.commonTint = hex;
        else if (bucket.commonTint !== hex) bucket.commonTint = -1;
        bucket.lit.setMatrixAt(index, this.world);
        bucket.paint.setMatrixAt(index, this.world);
        bucket.paint.setColorAt(index, bucket.wreck ? charred : this.tint.setHex(this.colors[slot]));
      }
      for (let j = 0; j < bucket.faces.length; j++) {
        const face = bucket.faces[j];
        this.lamps.setMatrixAt(lampCount, this.faceWorld.multiplyMatrices(this.world, face.local));
        this.lamps.setColorAt(lampCount, this.lensTint.copy(face.fixed ?? lampColor(face.channel, bits, phase, bucket.daylight)).multiplyScalar((face.fixed ? 1 : face.shade)/lampGain));
        lampCount++;
      }
      stats.shown++;
      stats.triangles += bucket.triangles;
    }
    for (const bucket of this.buckets.values()) {
      if (!bucket.occupied) {
        this.release(bucket);
        continue;
      }
      bucket.lit.count = bucket.paint.count = bucket.count;
      bucket.lit.visible = bucket.paint.visible = bucket.count > 0;
      if (!bucket.count) continue;
      const joined = bucket.singlePaint && bucket.commonTint >= 0;
      if (bucket.singlePaint) {
        bucket.lit.geometry = joined ? bucket.singlePaint.surface(bucket.commonTint) : bucket.singlePaint.fixed;
      }
      bucket.lit.instanceMatrix.needsUpdate = true;
      bucket.paint.visible = !joined;
      if (bucket.paint.visible) {
        bucket.paint.instanceMatrix.needsUpdate = true;
        bucket.paint.instanceColor!.needsUpdate = true;
      }
      stats.drawCalls += joined ? 1 : 2;
    }
    this.lamps.count = lampCount;
    this.lamps.visible = lampCount > 0;
    if (lampCount) {
      this.lamps.instanceMatrix.needsUpdate = true;
      this.lamps.instanceColor!.needsUpdate = true;
      stats.drawCalls++;
    }
    this.parked?.commit();
    if (this.parked?.mesh.visible) stats.drawCalls++;
    this.phase = phase;
    this.changed = false;
  }
  writeShadows(shadows: StreetShadows) {
    this.object.updateWorldMatrix(true, false);
    for (let slot = 0; slot < this.capacity; slot++) {
      const bucket = this.membership[slot];
      if (!bucket) continue;
      this.world.fromArray(this.matrices, slot * 16).premultiply(this.object.matrixWorld);
      shadows.append(bucket.id, bucket.damage, this.world);
    }
  }
  private disposeDraws({ lit, paint }: DrawPair) {
    this.retire?.(lit);
    this.retire?.(paint);
    lit.dispose();
    paint.dispose();
  }
  private release(bucket: Bucket, reuse = true) {
    this.buckets.delete(bucket.shapeKey);
    if (this.defaults.get(bucket.group) === bucket) this.defaults.delete(bucket.group);
    const { lit, paint } = bucket;
    this.object.remove(lit, paint);
    // Three includes the instance object's UUID in its node-builder key. Keep a few
    // draw objects available for returning traffic without keeping their old shells.
    if (reuse && this.warmDraws.length < 4) {
      for (const mesh of [lit, paint]) {
        mesh.visible = false;
        mesh.count = 0;
        mesh.geometry = this.unit;
        this.recycle?.(mesh, this.unit);
      }
      this.warmDraws.push({ lit, paint });
    } else this.disposeDraws(bucket);
    bucket.singlePaint?.dispose();
    bucket.dispose();
  }
  dispose() {
    this.object.removeFromParent();
    for (const bucket of this.buckets.values()) this.release(bucket, false);
    for (const pair of this.warmDraws) this.disposeDraws(pair);
    this.warmDraws.length = 0;
    this.membership.fill(undefined);
    this.lensCount = 0;
    this.object.clear();
    this.parked?.dispose();
    this.lamps.dispose();
    this.lampMaterial.dispose();
    this.unit.dispose();
  }
}
