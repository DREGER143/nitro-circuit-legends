// Retain representatives of the street's pipelines across car removal, fleet growth and garage refits.
import { Group, Matrix4, type DirectionalLight } from "three";
import { DistantShadows } from "./distant-shadows";
import type { VehicleLoader } from "./handle";
import { lampsOff } from "./lamps";
import { DepartingShell } from "./lod-blend";
import type { StreetFleet, StreetOptions } from "./street-fleet";
import { createVehicleView } from "./view";

export function vehiclePipelineSamples(
  loader: VehicleLoader, materials: StreetFleet["materials"], sun: DirectionalLight, options: StreetOptions
) {
  const group = new Group();
  group.name = "Vehicle pipeline samples";
  const view = createVehicleView(loader, materials.lit, materials.unlit, undefined, { shadowCapacity: 5 });
  const ground = new DistantShadows(sun, 1);
  let departing: DepartingShell | undefined;
  function dispose() {
    group.removeFromParent();
    options.retire?.(group);
    view.dispose();
    ground.dispose();
    departing?.dispose();
  }
  try {
    // Use the same constructors as play. All fitted parts and damage states share the 14-joint
    // near rig and the two static body layouts (fixed RGBA and tintable RGB).
    const variant = "sedan/american/1";
    const fit = { variant, wheelStyle: "spoke", addOns: ["roofRack"], paint: "#9f472b" };
    const near = view.spawn({ ...fit, damage: "dented" });
    const mid = view.spawn({ ...fit, lod: "mid" });
    const far = view.spawn({ ...fit, lod: "far", damage: "wrecked" });
    const frame = new Matrix4();
    // One triangle per source mesh exercises every outgoing material and vertex layout.
    departing = new DepartingShell(near.object, undefined, true);
    departing.present(frame, 0.5);
    group.add(near.object, mid.object, far.object, departing.object);

    // The uploader includes hidden draws, including the separate instance-colour paint draw.
    const fleet = view.fleet(3, { parkedSlots: 1, combineMovingPaint: true });
    fleet.place(0, variant, "mid", "intact", frame, fit.paint, lampsOff);
    fleet.place(1, variant, "far", "wrecked", frame, fit.paint, lampsOff);
    fleet.place(2, variant, "mid", "intact", frame, fit.paint, lampsOff, 0.5);
    fleet.commit(0);
    view.shadowObject!.layers.set(options.shadowLayer);
    group.add(fleet.object, ground.object, view.shadowObject!);
    view.commitShadows();
    group.visible = false;
    return { group, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
