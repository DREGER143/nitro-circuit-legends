import { streetSockets } from './_shared/street-castings';
import { lookControls } from "./_shared/look-controls";
// Build the articulated car or its traffic shell from the same regional body record.
import { garageControls, garageDefaults } from "./_shared/garage";
import { lookDefaults, carLook } from "./_shared/car-look";
import { panelText } from "./_shared/panel-text";
import { Group } from "three";
import { Assembly, Shape, col, defineAsset, num, sel, type Values, type Vec3 } from "./_shared/modeling";
import { daylightLens } from "./_shared/lamps";
import { pixelBody, pixelWheel, underglow } from "./_shared/pixel-car";
import { Surfaces } from "./_shared/body-surfaces";
import { cabinFittings } from "./_shared/cabin-fittings";
import { dentPoint } from "./_shared/equipment";
import { burnt, chassisDrop, sagTyre, ashPatches } from "./_shared/collision-finish";
import { deform, traffic } from "./_shared/traffic";
import {
  damages,
  designs,
  doorLayout,
  doorPanel,
  lampNames,
  panelNames,
  lods,
  names,
  socketLayout,
  track,
  selectDesign,
  selectRecord,
  styles,
  type Damage,
  type Design,
  type Lod
} from "./_shared/design";

function attach(
  assembly: Assembly,
  group: Group,
  surfaces: Surfaces,
  design: Design,
  damage: Damage,
  paint: string,
  trim: string,
  pivot: Vec3 = [0, 0, 0]
) {
  const offset = (shape: Shape) => {
    deform(shape, design, damage);
    // The origin of a wrecked door follows the lowered chassis.
    shape.transformFrom(0, -pivot[0], -pivot[1], -pivot[2]);
  };
  if (damage === "wrecked") ashPatches(surfaces.paint, surfaces.lit, design);
  for (const shape of [surfaces.lit, surfaces.paint, surfaces.trim, surfaces.glass]) offset(shape);
  if (!surfaces.lit.empty) assembly.lit(group, surfaces.lit);
  if (!surfaces.glass.empty) assembly.glazing(group, surfaces.glass);
  if (!surfaces.paint.empty)
    assembly.paint(group, surfaces.paint, damage === "wrecked" ? burnt : paint, 0.28, 0.1);
  if (!surfaces.trim.empty) {
    const trimMesh = assembly.paint(
      group,
      surfaces.trim,
      damage === "wrecked" ? "#23282a" : trim,
      0.28,
      0.1
    )!;
    trimMesh.name = "trim";
    if (design.batchStockTrim || design.pixel.recipe === "swat" || design.pixel.recipe === "tanker")
      trimMesh.geometry.userData.batchTrim = true;
    if (!Array.isArray(trimMesh.material)) trimMesh.material.name = "trim";
  }
  for (const lamp of lampNames(design)) {
    const shape = surfaces.lights[lamp]!;

    if (!shape.empty) {
      offset(shape);
      const target = assembly.part(assembly.parts[lamp] ? group.name + "-" + lamp : lamp, group);
      target.userData.circuit = lamp;
      assembly.light(target, shape, daylightLens[lamp].off);
    }
  }
}
function detailed(assembly: Assembly, design: Design, damage: Damage, paint: string, trim: string, limit: number) {
  const surfaces = new Surfaces(design),
    doors = doorLayout(design);
  const doorPanels = doors.map((door) => doorPanel(design, door));
  const panelIds = new Set([
    ...panelNames(design).filter((id) => !doorPanels.includes(id)),
    ...doors.map((door) => door.name)
  ]);
  const panels = new Map(Array.from(panelIds, (name) => [name, new Surfaces(design)]));
  pixelBody(design, damage, doors, surfaces, panels);
  cabinFittings(design, surfaces, damage);
  const all = [surfaces, ...panels.values()];
  const wheels = [1, -1].map(side => pixelWheel(design, side, "near", 10, damage === "wrecked"));
  const glow = new Shape();
  underglow(glow, design, damage);
  const vertices = all.reduce((count, surface) => count + surface.paint.mark() + surface.trim.mark() +
    surface.lit.mark() + surface.glass.mark() + Object.values(surface.lights).reduce((n, lamp) => n + lamp.mark(), 0), 0);
  if (vertices + glow.mark() + 2 * (wheels[0].mark() + wheels[1].mark()) > limit * 3) return false;
  const body = assembly.part("body");
  body.userData.windows = [
    ...surfaces.windows.map((window) => ({ ...window, door: null })),
    ...Array.from(panels).flatMap(([door, panel]) => panel.windows.map((window) => ({ ...window, door })))
  ];
  body.userData.flarePoints = Object.fromEntries(
    lampNames(design).map((name) => {
      const points = all.flatMap((surface) => surface.flarePoints[name] ?? []);
      return [
        name,
        points.map(({ position, facing, size }) => {
          const [x, y, z] = position;
          const centre =
            damage === "dented"
              ? dentPoint(design, x, y, z)
              : [x, y - (damage === "wrecked" ? chassisDrop : 0), z];
          return { position: centre, facing, size };
        })
      ];
    })
  );
  attach(assembly, body, surfaces, design, damage, paint, trim);
  if (!glow.empty) assembly.unlit(body, glow);
  for (const [name, panel] of panels) {
    const door = doors.find((door) => door.name === name);
    const [x, y, z] = door?.hinge ?? [0, 0, 0];
    const hinge: Vec3 = [x, y - (door && damage === "wrecked" ? chassisDrop : 0), z];
    const part = assembly.part(name, body, ...hinge);
    const surface = door?.kind === "slide" ? assembly.part(doorPanel(design, door), part) : part;
    attach(assembly, surface, panel, design, damage, paint, trim, hinge);
  }
  for (const circuit of lampNames(design)) {
    if (!assembly.parts[circuit]) assembly.part(circuit, body);
  }
  for (const side of [1, -1])
    for (const axle of [1, -1]) {
      const name = "wheel" + (axle > 0 ? "F" : "R") + (side > 0 ? "L" : "R");
      const wheelHeight = design.radius - (damage === "wrecked" ? chassisDrop : 0);
      const part = assembly.part(
        name,
        assembly.root,
        (side * track(design)) / 2,
        wheelHeight,
        (axle * design.base) / 2
      );
      const tire = new Group();
      tire.name = "tire";
      part.add(tire);
      const shape = wheels[side === 1 ? 0 : 1];
      if (damage === "wrecked" && axle === 1) {
        sagTyre(shape, 0, 0, 0, design.radius);
        shape.shadeFrom(0, () => 0.32);
      }
      assembly.lit(tire, shape);
    }
  for (const [key, pos] of Object.entries({ ...socketLayout(design), ...streetSockets(design) })) {
    const [x, y, z] = pos;
    assembly.socket(key, x, y - (damage === "wrecked" && y > 0 ? chassisDrop : 0), z);
  }
  return true;
}
import { factory } from "./_shared/pixel/factory";
import { detailCache } from "./_shared/detail-cache";
export const { info, create } = defineAsset({
  id: "vehicle-car",
  title: "City Road Vehicle",
  summary:
    "An articulated city car with traffic shells, functional lamps, seats and three damage states.",
  tags: ["city", "vehicle", "traffic", "car"],
  roughness: 0.39,
  metalness: 0.07,
  parameters: {
    ...garageControls(false),
    ...lookControls,
    class: sel("Vehicle class", "police", names),
    style: sel("City style", "american", styles),
    variant: num(
      "Variant",
      1,
      1,
      Math.max(...designs.map((d) => Number(d.id.split("/")[2]))),
      1,
      "variation"
    ),
    lod: sel("Detail", "near", lods),
    damage: sel("Damage", "intact", damages),
    paintColor: col("Body paint", designs[0].paints[0]),
    trimColor: col("Second colour", designs[0].trim)
  },
  panelText,
  defaults(values, changed, touched) {
    const editingVariant = changed.size === 1 && changed.has("variant");
    const candidates = editingVariant
      ? designs.filter((d) => Number(d.id.split("/")[2]) === values.variant)
      : designs;
    const design = selectRecord(
      candidates,
      String(values.class),
      String(values.style),
      Number(values.variant),
      changed.has("style") && !changed.has("class")
    );
    garageDefaults(design, values, touched);
    lookDefaults(design, values, touched);
    values.class = design.class;
    values.variant = Number(design.id.split("/")[2]);
    values.style = design.style;
    if (!touched.has("paintColor")) values.paintColor = design.paints[0];
    if (!touched.has("trimColor")) values.trimColor = design.trim;
  },
  build(assembly, values: Values, touched) {
    const record = selectDesign(String(values.class), String(values.style), Number(values.variant)),
      lod = values.lod as Lod,
      damage = values.damage as Damage;
    const paint = String(values.paint),
      trim = damage === "wrecked" ? "#23282a" : String(values.secondary);
    const design = { ...carLook(record, values, touched),
      batchStockTrim: !touched.has("trimColor") && !touched.has("secondary"), trim: String(values.secondary), words: values.words === undefined ? record.words && panelText(record.words) : panelText(String(values.words)) };
    const limit = lod === "mid" ? 1200 : lod === "far" ? 250 : design.body === "bus" ? 6500 : 4500;
    const key = [design.id, lod, damage].join("/");
    const shape = JSON.stringify([design.pixel.pattern, design.pixel.number, design.pixel.roof,
      design.pixel.spoiler, design.pixel.wheels, !!(design.pixel.glow && design.pixel.glow !== "none"), design.words, design.addOns, !!design.garage]);
    const last = detailCache.get(key);
    // At traffic detail rim styles use the same facets. Extra rails do not reduce the factory mesh.
    const sameTrafficPrint = lod !== "near" && design.words === record.words &&
      design.pixel.pattern === record.pixel.pattern && design.pixel.number === record.pixel.number &&
      record.addOns.every(name => design.addOns.includes(name));
    const stock = [...touched].every(key => ["class","variant","style","lod","damage","paint","paintColor","secondary","trimColor"].includes(key)) && values.words === undefined;
    const measured = stock || sameTrafficPrint ? factory[design.id]?.levels[lods.indexOf(lod)*3 + damages.indexOf(damage)] : 0;
    for (let level = last?.shape === shape ? last.level : measured ?? 0; level <= 2; level++) {
      const car = level ? {...design, pixel: {...design.pixel, compactDetail:true, coarsePrint:level === 2}} : design;
      const fits = lod === "near" ? detailed(assembly, car, damage, paint, trim, limit) :
        traffic(assembly, car, lod === "far", damage, paint, trim, limit);
      if (fits) {
        detailCache.set(key, {shape, level});
        return;
      }
    }
    throw new RangeError("Vehicle exceeds its triangle budget: " + key);
  }
});
