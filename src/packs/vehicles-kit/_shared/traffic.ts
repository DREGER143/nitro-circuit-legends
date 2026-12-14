// Assemble a traffic shell with paint, rolling gear and addressable lamp ranges.
import { Color } from "three";
import { Assembly, Shape } from "./modeling";
import { Surfaces } from "./body-surfaces";
import { doorLayout, lampNames, track, type Design, type Damage, type Lamp } from "./design";
import { burnt, chassisDrop, sagTyre, ashPatches } from "./collision-finish";
import { dentPoint } from "./equipment";
import { daylightLens } from "./lamps";
import { pixelBody, pixelWheel, underglow } from "./pixel-car";
import { attachTraffic, cachedDistant } from "./traffic-mesh";
import { trafficSeats } from "./traffic-seats";

// Apply chassis damage and recalculate normals on folded faces.
export function deform(shape: Shape, design: Design, damage: Damage) {
  if (damage === "intact") return;
  const positions = shape.positions;
  for (let i = 0; i < positions.length; i += 3) {
    if (damage === "wrecked") positions[i + 1] -= chassisDrop;
    else {
      if (positions[i+2] < design.length*0.245) continue;
      const xyz = dentPoint(design, positions[i], positions[i + 1], positions[i + 2]);
      positions[i] = xyz[0];
      positions[i + 1] = xyz[1];
      positions[i + 2] = xyz[2];
    }
  }
  if (damage === "dented") {
    for (let i = 0; i < positions.length; i += 9) {
      if (Math.max(positions[i + 2], positions[i + 5], positions[i + 8]) < design.length * 0.245)
        continue;
      const ax = positions[i + 3] - positions[i],
        ay = positions[i + 4] - positions[i + 1],
        az = positions[i + 5] - positions[i + 2],
        bx = positions[i + 6] - positions[i],
        by = positions[i + 7] - positions[i + 1],
        bz = positions[i + 8] - positions[i + 2];
      const x = ay * bz - az * by,
        y = az * bx - ax * bz,
        z = ax * by - ay * bx,
        normalLength = Math.hypot(x, y, z);
      if (normalLength > 1e-12)
        for (let j = i; j < i + 9; j += 3) {
          shape.normals[j] = x / normalLength;
          shape.normals[j + 1] = y / normalLength;
          shape.normals[j + 2] = z / normalLength;
        }
    }
  }
}

export function traffic(
  assembly: Assembly,
  design: Design,
  far: boolean,
  damage: Damage,
  paint: string,
  trim: string,
  limit: number
) {
  const wreck = damage === "wrecked";
  const tint = wreck ? burnt : paint;
  const look = far ? JSON.stringify([design.pixel, design.addOns, design.words, !!design.garage, damage, trim]) : undefined;
  const cached = look && cachedDistant(design.id, look);
  if (cached) {
    attachTraffic(assembly, cached, tint, design.id);
    return true;
  }
  const surfaces = new Surfaces(design);
  const tire = new Shape();
  pixelBody(design, damage, doorLayout(design), surfaces, new Map(), far ? "far" : "mid");
  if (wreck && design.cab[3] > design.length * .4) {
    // A forward cab exposes the dashboard when the nose folds behind it.
    surfaces.lit.panel(0, design.belt - .047, design.cab[3] + .015, "+z",
      design.width * .86 - .076, .153 - .076, "#363b40");
  }
  if (!far && !wreck) trafficSeats(design, surfaces.lit);
  const color=new Color(wreck ? "#23282a" : trim);
  surfaces.lit.positions.push(...surfaces.trim.positions);
  surfaces.lit.normals.push(...surfaces.trim.normals);
  for(let i=0;i<surfaces.trim.colors.length;i+=3) {
    const shade=surfaces.trim.colors[i];
    surfaces.lit.colors.push(shade*color.r,shade*color.g,shade*color.b);
  }
  trafficWheels(design, surfaces, far, wreck, tire);
  const groups = lampNames(design),
    shapes = [surfaces.lit, surfaces.paint, surfaces.glass, ...groups.map((n) => surfaces.lights[n]!)];
  const glow = new Shape();
  underglow(glow, design, damage);
  if (shapes.reduce((count, shape) => count + shape.mark(), tire.mark() + glow.mark()) > limit * 3)
    return false;
  if (wreck) ashPatches(surfaces.paint, surfaces.lit, design);
  for (const shape of shapes) deform(shape, design, damage);
  surfaces.lit.positions.push(...tire.positions);
  surfaces.lit.normals.push(...tire.normals);
  surfaces.lit.colors.push(...tire.colors);
  const glassStart = surfaces.lit.mark();
  surfaces.lit.positions.push(...surfaces.glass.positions);
  surfaces.lit.normals.push(...surfaces.glass.normals);
  surfaces.lit.colors.push(...surfaces.glass.colors);
  const lamps = new Shape(),
    ranges: Partial<Record<Lamp, [number, number]>> = {};
  const lampShades:number[]=[];
  for (const name of groups) {
    const shape = surfaces.lights[name]!,
      start = lamps.mark(),
      color = new Color(daylightLens[name].off);
    lamps.positions.push(...shape.positions);
    lamps.normals.push(...shape.normals);
    for (let i = 0; i < shape.mark(); i++) {
      const shade=shape.colors[i*3];
      if(i%3===0) lampShades.push(shade);
      lamps.colors.push(color.r*shade,color.g*shade,color.b*shade);
    }
    ranges[name] = [start, shape.mark()];
  }
  underglow(lamps, design, damage);
  attachTraffic(assembly, {
    lit: surfaces.lit, paint: surfaces.paint, lamps, ranges, shades: lampShades, glassStart
  }, tint, design.id, look);
  return true;
}

function trafficWheels(design: Design, surfaces: Surfaces, far: boolean, wreck: boolean, tire: Shape) {
  const used = [surfaces.lit, surfaces.paint, surfaces.glass, ...Object.values(surfaces.lights)]
    .reduce((sum, surface) => sum + surface.mark() / 3, 0);
  const available = 1200 - used - (wreck ? 16 : 0);
  const facets = far ? 6 : Math.max(6, Math.min(10, Math.floor((available - 8) / 40)*2));
  const detail = far ? "far" : "mid";
  const shared = [pixelWheel(design, -1, detail, facets), pixelWheel(design, 1, detail, facets)];
  const wheelRadius = design.radius,
    centre = wheelRadius - (wreck ? chassisDrop : 0);
  for (const side of [-1, 1])
    for (const axle of [-1, 1]) {
      const x = (side * track(design)) / 2,
        z = (axle * design.base) / 2;
      const mark = tire.mark();
      const wheel = shared[side > 0 ? 1 : 0];
      tire.positions.push(...wheel.positions);
      tire.normals.push(...wheel.normals);
      tire.colors.push(...wheel.colors);
      tire.transformFrom(mark, x, centre, z);
      if (wreck) {
        // At the contact patch the traffic tread has the same shoulder as the near tyre.
        for (let i = mark * 3; i < tire.positions.length; i += 3) {
          if (tire.positions[i+1] - centre > -wheelRadius + .001) continue;
          const depth = (tire.positions[i] - x) * side;
          if (depth > 0) tire.positions[i] = x + side * design.tyre * .37;
        }
        sagTyre(tire, mark, x, centre, wheelRadius);
      }
    }
}
