// Keep articulated, moving, parked and shadow-only representations in the same world-space frame.
import { Group, type DirectionalLight, type MeshBasicMaterial, type MeshStandardMaterial } from "three";
import type { RecycleDraw } from "./fleet";
import { DistantShadows } from "./distant-shadows";
import type { VehicleLoader } from "./handle";
import type { VehicleConfig } from "./lookup";
import type { StreetShadows } from "./street-shadows";
import type { RetireDraws, StreetVehicle } from "./street-vehicle";
import { createVehicleView } from "./view";

export interface StreetOptions {
  midDistance: number;
  shadowLayer: number;
  config?: VehicleConfig;
  retire?: RetireDraws;
  recycle?: RecycleDraw;
}

export class StreetFleet {
  readonly view;
  readonly fleet;
  readonly object = new Group();
  private readonly shadows: DistantShadows;
  private readonly fringe: StreetVehicle[] = [];
  private readonly moving: number[] = [];
  private readonly parked: number[] = [];

  constructor(loader: VehicleLoader, readonly materials: { lit: MeshStandardMaterial; unlit: MeshBasicMaterial },
    sun: DirectionalLight, readonly capacity: number, private readonly options: StreetOptions) {
    this.shadows = new DistantShadows(sun, capacity);
    this.view = createVehicleView(loader, materials.lit, materials.unlit, undefined, {
      shadowCapacity: capacity, config: options.config, retire: options.retire, recycle: options.recycle
    });
    this.view.shadowObject!.layers.set(options.shadowLayer);
    this.fleet = this.view.fleet(2 * capacity, { parkedSlots: capacity, combineMovingPaint: true });
    this.object.add(this.fleet.object, this.view.shadowObject!, this.shadows.object);
    for (let i = capacity - 1; i >= 0; i--) {
      this.moving.push(i);
      this.parked.push(capacity + i);
    }
  }

  hide(model: StreetVehicle) {
    if (model.slot < 0) return;
    this.fleet.hide(model.slot);
    (model.slot < this.capacity ? this.moving : this.parked).push(model.slot);
    model.slot = -1;
  }

  private band(model: StreetVehicle) {
    const threshold = this.options.midDistance + (model.mid ? 5 : -5);
    return model.distance < threshold ? "mid" : "far";
  }

  place(model: StreetVehicle, isParked: boolean, coverage = 1, band: "mid" | "far" = this.band(model), time = 0) {
    model.mid = band === "mid";
    if (model.fitted) {
      this.hide(model);
      model.drawFittedShell(this.view, band, this.object, time);
      model.detail.arrive(model, coverage);
      return;
    }
    model.releaseKit();
    isParked ||= coverage < 1;
    if (model.slot >= 0 && (model.slot >= this.capacity) !== isParked) this.hide(model);
    if (model.slot < 0) model.slot = (isParked ? this.parked : this.moving).pop()!;
    this.fleet.place(model.slot, model.info.variant.id, band, model.damage, model.fleetMatrix, model.paint, model.lamps, coverage);
  }

  begin() {
    this.shadows.begin();
  }

  draw(model: StreetVehicle, near: boolean, parked: boolean, slope: number, time: number, container: Group) {
    const band = near ? "near" : model.visible ? this.band(model) : undefined;
    if (!band) model.detail.hide();
    const coverage = band ? model.detail.select(model, this, container, band, time) : 1;
    if (band === "near") {
      if (!model.root.parent) container.add(model.root);
      model.articulate(this.view, time);
      model.detail.arrive(model, coverage);
    } else if (band) {
      this.place(model, parked, coverage, band, time);
    } else {
      model.releaseKit();
      this.hide(model);
      if (model.shadowOnly) this.fringe.push(model);
    }
    if (model.visible || model.shadowOnly) this.shadows.place(model.info.variant.id, model.damage, model.matrix, slope);
  }

  private submitFringe = (shadows: StreetShadows) => {
    for (const model of this.fringe) shadows.append(model.info.variant.id, model.damage, model.fleetMatrix);
  };

  commit(time: number) {
    this.shadows.end();
    this.fleet.commit(time);
    this.view.commitShadows(this.submitFringe);
    this.fringe.length = 0;
  }

  dispose() {
    this.options.retire?.(this.object);
    this.shadows.dispose();
    this.view.dispose();
    this.object.removeFromParent();
  }
}
