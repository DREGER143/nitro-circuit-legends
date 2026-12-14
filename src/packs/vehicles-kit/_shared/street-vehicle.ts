// Present one resolved pack vehicle from a transform, joint controls, paint and lamp state.
import { Group, Matrix4, Object3D, type Vector3 } from "three";
import { cabinFloor, designs, type Damage, type Lod } from "./design";
import type { VehicleAppearance } from "./look";
import type { GarageSelection } from "./garage";
import { paintHex, configuredStreetPaint, resolveVehicle, vehicleInfo, vehicleCatalogue, type VehicleConfig } from "./lookup";
import { lampsOff, type LampState } from "./lamps";
import type { Vec3 } from "./modeling";
import { DetailChange } from "./detail-change";
import { streetPalette } from "./street-palette";
import type { createVehicleView } from "./view";

type View = ReturnType<typeof createVehicleView>;
export type RetireDraws = (object: Object3D) => void;
export interface VehicleFit extends GarageSelection, VehicleAppearance {
  /** Draw this fit on the factory body, independent of the creator's class and variant settings. */
  readonly stock?: boolean;
}
interface Transform {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
export interface VehicleSource extends Transform {
  id: number;
  variant: string;
  vehicleClass: string;
  style: string;
  color: number;
}
interface Joints {
  pitch: number;
  roll: number;
  lift: number;
  spin: number;
  steer: number;
  crank?: number;
  doorSeat: number;
  doorFraction: number;
}
const byId = new Map(vehicleCatalogue.records.map(record => [record.variant.id as string, record]));
const body = new Object3D();

function sameAddOns(a?: readonly string[], b?: readonly string[]) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export class StreetVehicle {
  readonly root = new Group();
  readonly matrix = new Matrix4();
  readonly bodyMatrix = new Matrix4();
  readonly lamps: LampState = { ...lampsOff };
  readonly joints: Joints = { pitch: 0, roll: 0, lift: 0, spin: 0, steer: 0,
    doorSeat: 0, doorFraction: 0 };
  readonly info;
  readonly detail;
  readonly id: number;
  readonly cabinHeight: number;
  readonly floorHeight: number;
  kit?: ReturnType<View["spawn"]>;
  slot = -1;
  frame = 0;
  parked = false;
  slope = 0;
  mid = false;
  visible = false;
  shadowOnly = false;
  distance = Infinity;
  priority = Infinity;
  private fit: VehicleFit | null = null;
  private stockPaint: string;
  private readonly mount: Matrix4;
  private readonly previous = new Float64Array(4);
  private readonly livery?: string;
  private readonly sourceVariant: string;
  private readonly sourceClass: string;
  private readonly sourceStyle: string;
  private sourceColor: number;
  private restHeight = 0;

  constructor(source: VehicleSource, palette: readonly number[], public damage: Damage,
    private readonly forwardRotation = 0, config?: VehicleConfig, private readonly retire?: RetireDraws) {
    this.id = source.id;
    this.sourceVariant = source.variant;
    this.sourceClass = source.vehicleClass;
    this.sourceStyle = source.style;
    this.info = byId.get(source.variant) ?? vehicleInfo(resolveVehicle({
      class: source.vehicleClass, style: source.style, seed: source.id
    }));
    const variant = this.info.variant;
    const design = designs.find(row => row.id === variant.id);
    this.cabinHeight = design?.height ?? this.info.sockets.roofTop.position[1];
    this.floorHeight = design ? cabinFloor(design) : 0;
    const fixed = variant.role !== "civilian" && variant.role !== "delivery";
    this.livery = (config && configuredStreetPaint(config, variant)) ?? (fixed ? variant.paints[0] : undefined);
    this.sourceColor = source.color;
    this.stockPaint = this.resolvePaint(source.color, palette);
    this.mount = new Matrix4().makeRotationY(forwardRotation);
    this.detail = new DetailChange(retire);
    this.capture(source);
    this.root.name = variant.id;
  }

  matches(source: VehicleSource) {
    return this.id === source.id && this.sourceVariant === source.variant &&
      this.sourceClass === source.vehicleClass && this.sourceStyle === source.style;
  }

  private resolvePaint(color: number, palette: readonly number[]) {
    if (this.livery) return this.livery;
    const variant = this.info.variant;
    if (!Number.isInteger(color) || color < 0 || color > 0xffffff) return variant.paints[0];
    const hex = "#" + color.toString(16).padStart(6, "0");
    if (streetPalette[variant.style].includes(hex)) return hex;
    return variant.paints[Math.max(0, palette.indexOf(color)) % variant.paints.length];
  }

  get paint() {
    return this.fit?.paint === undefined ? this.stockPaint : paintHex(this.fit.paint) ?? this.info.variant.paints[0];
  }

  get fitted() {
    return this.fit !== null;
  }

  setAppearance(fit: VehicleFit | null) {
    const old = this.fit;
    if (old === fit) return;
    if (old && fit &&
        old.stock === fit.stock && old.paint === fit.paint && old.secondary === fit.secondary &&
        old.trim === fit.trim && old.pattern === fit.pattern && old.words === fit.words &&
        old.number === fit.number && old.wheels === fit.wheels && old.wheelStyle === fit.wheelStyle &&
        old.rims === fit.rims && old.spoiler === fit.spoiler && old.roof === fit.roof &&
        old.tint === fit.tint && old.glow === fit.glow && sameAddOns(old.addOns, fit.addOns)) return;
    this.detail.hide();
    this.releaseKit();
    this.fit = fit;
  }

  capture(at: Transform) {
    this.previous[0] = at.x;
    this.previous[1] = at.y;
    this.previous[2] = at.z;
    this.previous[3] = at.yaw;
  }

  update(at: Transform, alpha: number, color: number, palette: readonly number[]) {
    const [x, y, z, yaw] = this.previous;
    this.root.position.set(x + (at.x - x) * alpha, y + (at.y - y) * alpha, z + (at.z - z) * alpha);
    let turn = (at.yaw - yaw + Math.PI) % (Math.PI * 2);
    if (turn < 0) turn += Math.PI * 2;
    this.root.rotation.y = yaw + (turn - Math.PI) * alpha;
    this.root.updateMatrix();
    this.matrix.multiplyMatrices(this.root.matrix, this.mount);
    body.position.set(0, this.joints.lift, 0);
    body.rotation.set(this.joints.pitch, 0, this.joints.roll);
    body.updateMatrix();
    this.bodyMatrix.multiplyMatrices(this.matrix, body.matrix);
    if (color === this.sourceColor) return false;
    this.sourceColor = color;
    const previousPaint = this.paint;
    this.stockPaint = this.resolvePaint(color, palette);
    if (this.paint === previousPaint) return false;
    this.kit?.setPaint(this.paint);
    return true;
  }

  private handle(view: View, lod: Lod) {
    if (!this.kit) {
      this.kit = view.spawn({ ...this.fit, variant: this.info.variant.id, paint: this.paint, lod, damage: this.damage });
    } else if (this.kit.lod === lod && this.kit.damage === this.damage) {
      return this.kit;
    } else {
      this.detail.restoreSurfaces();
      this.retire?.(this.kit.object);
      this.kit.configure(lod, this.damage);
    }
    if (lod === "near") this.restHeight = this.kit.parts.body.position.y;
    return this.kit;
  }

  articulate(view: View, time: number) {
    const kit = this.handle(view, "near");
    if (kit.object.parent !== this.root) {
      kit.object.matrixAutoUpdate = true;
      kit.object.rotation.y = this.forwardRotation;
      this.root.add(kit.object);
    }
    const joints = this.joints;
    kit.parts.body.rotation.set(joints.pitch, 0, joints.roll);
    kit.parts.body.position.y = this.restHeight + joints.lift;
    kit.setWheels(joints.spin, joints.steer);
    if (joints.crank !== undefined) kit.setCrank(joints.crank);
    const door = this.info.seatPlacements[joints.doorSeat]?.door;
    for (const part of this.info.doors) kit.setDoor(part.name, part.name === door ? joints.doorFraction : 0);
    kit.setLamps(this.lamps);
    kit.tick(time);
  }

  drawFittedShell(view: View, lod: "mid" | "far", container: Group, time: number) {
    const kit = this.handle(view, lod);
    if (kit.object.parent !== container) {
      container.add(kit.object);
      if (!this.root.children.length) this.root.removeFromParent();
    }
    kit.object.matrixAutoUpdate = false;
    kit.object.matrix.copy(this.fleetMatrix);
    kit.object.matrixWorldNeedsUpdate = true;
    kit.setLamps(this.lamps);
    kit.tick(time);
  }

  releaseKit() {
    if (!this.kit) return;
    this.detail.restoreSurfaces();
    this.retire?.(this.kit.object);
    this.kit.dispose();
    this.kit = undefined;
    if (!this.root.children.length) this.root.removeFromParent();
  }

  get fleetMatrix() {
    return "riderPose" in this.info ? this.bodyMatrix : this.matrix;
  }

  // Fork and crank sockets move with their joints. Other seating targets follow the sprung body.
  target(name: string, fallback: Vec3, out: Vector3) {
    const live = this.kit?.sockets[name];
    if (live && this.kit?.lod === "near" && "riderPose" in this.info) return live.getWorldPosition(out);
    const socket = (this.info.sockets as Record<string, { position: Vec3 }>)[name];
    return out.fromArray(socket?.position ?? fallback).applyMatrix4(this.bodyMatrix);
  }

  seatPoint(index: number, out: Vector3) {
    return this.target("seat" + index, this.localSeat(index), out);
  }

  localSeat(index: number) {
    return this.info.seatPlacements[index]?.hips.position ?? this.info.seatPlacements[0]?.hips.position ?? this.info.bounds.centre;
  }

  centre(out: Vector3) {
    return out.fromArray(this.info.bounds.centre).applyMatrix4(this.matrix);
  }
}
