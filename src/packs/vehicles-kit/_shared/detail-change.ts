// Keep both sides of a visible LOD handover in the same moving frame for a quarter of a second.
import type { Group } from "three";
import { ArrivingSurfaces, DepartingShell } from "./lod-blend";
import type { Lod } from "./design";
import type { StreetVehicle, RetireDraws } from "./street-vehicle";
import type { StreetFleet } from "./street-fleet";

const duration = 0.25;

export class DetailChange {
  private from?: DepartingShell;
  private incoming?: ArrivingSurfaces;
  private previous?: Lod;
  private started = 0;
  private sprung = false;
  private x = Infinity;
  private z = Infinity;
  fraction = 1;

  constructor(private readonly retire?: RetireDraws) {}

  private capture(model: StreetVehicle, street: StreetFleet, lod: Lod, time: number) {
    if (model.kit?.lod === lod) {
      return new DepartingShell(model.kit.object, lod === "near" ? undefined : street.materials);
    }
    const handle = street.view.spawn({ variant: model.info.variant.id, paint: model.paint, lod, damage: model.damage });
    try {
      handle.setLamps(model.lamps);
      handle.tick(time);
      return new DepartingShell(handle.object, street.materials);
    } finally {
      handle.dispose();
    }
  }
  select(model: StreetVehicle, street: StreetFleet, container: Group, next: Lod, time: number) {
    const at = model.root.position;
    if (Math.hypot(at.x - this.x, at.z - this.z) > 8) this.hide();
    this.x = at.x;
    this.z = at.z;
    if (this.previous && this.previous !== next) {
      this.finish();
      this.sprung = this.previous !== "near" && "riderPose" in model.info;
      this.from = this.capture(model, street, this.previous, time);
      container.add(this.from.object);
      this.started = time;
    }
    this.previous = next;
    if (!this.from) return 1;
    this.fraction = Math.min(1, Math.max(0, (time - this.started) / duration));
    if (this.fraction >= 1) {
      this.finish();
      return 1;
    }
    this.from.present(this.sprung ? model.bodyMatrix : model.matrix, Math.min(1, 2 * (1 - this.fraction)));
    // The old surface covers the first half. The new one is solid as the old one disappears.
    return Math.min(1, 2 * this.fraction);
  }
  arrive(model: StreetVehicle, opacity: number) {
    if (opacity < 1 && model.kit) this.incoming ??= new ArrivingSurfaces(model.kit.object);
    if (opacity < 1) this.incoming?.present(opacity);
    else this.restoreSurfaces();
  }
  restoreSurfaces() {
    this.incoming?.dispose();
    this.incoming = undefined;
  }
  private finish() {
    this.restoreSurfaces();
    if (this.from) {
      this.retire?.(this.from.object);
      this.from.dispose();
    }
    this.from = undefined;
    this.fraction = 1;
  }
  hide() {
    this.finish();
    this.previous = undefined;
  }
}
