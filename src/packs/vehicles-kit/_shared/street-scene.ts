// Own the vehicle models, select detail for one camera and submit each visible street vehicle once.
import { Group, type Camera, type DirectionalLight } from "three";
import type { VehicleLoader } from "./handle";
import { StreetFleet, type StreetOptions } from "./street-fleet";
import { vehiclePipelineSamples } from "./street-warm-up";
import { StreetSelection } from "./street-selection";
import type { StreetVehicle, VehicleFit, VehicleSource } from "./street-vehicle";

export abstract class StreetScene<Source extends VehicleSource, Model extends StreetVehicle> {
  readonly object = new Group();
  readonly meshes = new Map<number, Model>();
  private readonly pendingFits = new Map<number, VehicleFit>();
  private readonly selection = new StreetSelection();
  readonly nearIds = this.selection.nearIds;
  protected street?: StreetFleet;
  private samples?: ReturnType<typeof vehiclePipelineSamples>;
  protected frame = 0;

  protected constructor(private readonly loader: VehicleLoader, private readonly surfaces: StreetFleet["materials"],
    private readonly sun: DirectionalLight, private readonly nearLimit: number, private readonly options: StreetOptions) {
    sun.shadow.camera.layers.enable(options.shadowLayer);
  }

  protected abstract createModel(source: Source): Model;
  /** Release any host-owned occupants or markers when the model is replaced or removed. */
  protected abstract releaseAttachments(model: Model): void;

  /** Apply a garage selection, including one delivered before the vehicle's first draw. */
  setAppearance(vehicleId: number, fit: VehicleFit | null) {
    const model = this.meshes.get(vehicleId);
    if (model) model.setAppearance(fit);
    else if (fit) this.pendingFits.set(vehicleId, fit);
    else this.pendingFits.delete(vehicleId);
  }

  private model(source: Source) {
    let model = this.meshes.get(source.id);
    if (model?.matches(source)) return model;
    if (model) this.drop(model);
    model = this.createModel(source);
    this.meshes.set(model.id, model);
    const fit = this.pendingFits.get(model.id);
    if (fit) {
      model.setAppearance(fit);
      this.pendingFits.delete(model.id);
    }
    return model;
  }

  capture(sources: readonly Source[]) {
    for (const source of sources) this.model(source).capture(source);
  }

  private reserve(count: number) {
    if (this.street && this.street.capacity >= count) return this.street;
    for (const model of this.meshes.values()) {
      model.detail.hide();
      model.releaseKit();
      model.slot = -1;
    }
    this.street?.dispose();
    const capacity = 2 ** Math.ceil(Math.log2(Math.max(16, count)));
    this.street = new StreetFleet(this.loader, this.surfaces, this.sun, capacity, this.options);
    this.object.add(this.street.object);
    return this.street;
  }

  protected drawStreet(sources: readonly Source[], camera: Camera, time: number,
    prepare: (source: Source, model: Model) => number, drawAttachments: (source: Source, model: Model) => void) {
    this.frame++;
    const cut = this.selection.begin(camera);
    for (const source of sources) {
      const model = this.model(source);
      if (cut) model.detail.hide();
      const priority = prepare(source, model);
      model.frame = this.frame;
      this.selection.include(model, priority);
    }
    this.pendingFits.clear();
    const street = this.reserve(this.selection.finish(this.nearLimit));
    street.begin();
    for (const model of this.meshes.values()) {
      if (model.frame !== this.frame) this.drop(model);
      else if (!model.visible || this.nearIds.has(model.id)) street.hide(model);
    }
    for (const source of sources) {
      const model = this.meshes.get(source.id)!;
      street.draw(model, this.nearIds.has(model.id), model.parked, model.slope, time, this.object);
      drawAttachments(source, model);
    }
    street.commit(time);
  }

  protected stagePipelines() {
    this.samples ??= vehiclePipelineSamples(this.loader, this.surfaces, this.sun, this.options);
    this.object.add(this.samples.group);
    return this.samples.group;
  }

  protected disposePipelines() {
    this.samples?.dispose();
    this.samples = undefined;
  }

  protected warmStreet(sources: readonly Source[], prepare: (source: Source, model: Model) => void) {
    if (!sources.length) return;
    const street = this.reserve(16);
    const first = this.model(sources[0]);
    prepare(sources[0], first);
    street.hide(first);
    this.object.add(first.root);
    first.articulate(street.view, 0);
    if (sources.length > 1) {
      const second = this.model(sources[1]);
      prepare(sources[1], second);
      street.place(second, false);
    }
    street.commit(0);
  }

  private drop(model: Model) {
    model.detail.hide();
    model.releaseKit();
    this.street?.hide(model);
    this.releaseAttachments(model);
    model.root.removeFromParent();
    this.meshes.delete(model.id);
  }

  protected clearStreet() {
    this.pendingFits.clear();
    for (const model of this.meshes.values()) this.drop(model);
    this.street?.dispose();
    this.street = undefined;
    this.nearIds.clear();
  }
}
