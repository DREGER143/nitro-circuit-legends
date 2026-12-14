import { attachTraffic, cachedDistant } from "./_shared/traffic-mesh";
import { bikeFinishes, bikeTransfers } from "./_shared/bike-finish";
import { lookControls } from "./_shared/look-controls";
import { panelText } from "./_shared/panel-text";
import { daylightLens } from "./_shared/lamps";
// Build, articulate and damage the motorbike, scooter and bicycle procedural modules.
import { garageControls, garageDefaults, garageDesign } from "./_shared/garage";
// Assemble the bike frame, steering fork and pedals for articulated and traffic detail.
import { Color, Group, Triangle, Vector3 } from "three";
import { Assembly, Shape, col, defineAsset, num, sel, type Vec3 } from "./_shared/modeling";
import { bikes, bikeSockets, bikeLamps, reflectorCentre, type Bike } from "./_shared/bike-design";
import { BikePiece, bikeFrame, cycleWheel, luggageCase, neckOf } from "./_shared/bike-forms";
import { damages, lods, selectRecord, type Damage, type Lamp, type Lod } from "./_shared/design";
import { burnt } from "./_shared/collision-finish";

const origin: Vec3 = [0, 0, 0];
function displaced(bike: Bike, state: Damage, point: Vec3): Vec3 {
  if (state === "intact") return point;
  const [x, y, z] = point;
  const front = Math.max(0, Math.min(1, z / (bike.wheelBase * 0.5)));
  const wreck = state === "wrecked";
  const reach = Math.min(1, y / bike.grip[1]);
  if (!wreck) {
    // The steering head has twisted on impact. The front axle kicks out while the
    // high end of the bar rolls down on one side. Road contacts stay at Y = 0.
    const weight = Math.min(1, front * 1.75);
    const low = Math.min(1, Math.max(0, 1.43 - reach));
    const angle = -0.91 * weight;
    const dz = z - bike.wheelBase * 0.4;
    const rotatedX = x * Math.cos(angle) + dz * Math.sin(angle);
    const rotatedZ = dz * Math.cos(angle) - x * Math.sin(angle) + bike.wheelBase * 0.4;
    return [
      rotatedX - weight * (0.26 + low * 0.32),
      y * (1 - 0.32 * weight) + x * reach * weight * 0.71,
      rotatedZ - weight * (0.23 + low * 0.23)
    ];
  }
  const bend = front * 0.82;
  const axleShift = bend * (0.53 - 0.25 * reach);
  const foldedY = y * (1 - bend * (0.23 + reach * 0.33));
  const foldedZ = z - bend * (0.53 + reach * 0.19);
  // The folded machine has come to rest on its side, with both tyre edges at road level.
  const cosine = 0.36,
    sine = Math.sqrt(1 - cosine * cosine);
  const tyreOffset = bike.tyre * 0.3 * sine;
  const restingY = foldedY * cosine - x * sine + tyreOffset;
  return [x * cosine + foldedY * sine + axleShift, restingY < 0 ? restingY * 0.06 : restingY, foldedZ];
}
function append(to: Shape, from: Shape) {
  to.positions.push(...from.positions);
  to.normals.push(...from.normals);
  to.colors.push(...from.colors);
}
function construct(assembly: Assembly, bike: Bike, lod: Lod, state: Damage, tint: string, trim: string) {
  const near = lod === "near";
  const materialColor = state === "wrecked" ? burnt : tint;
  const look = lod === "far" ? JSON.stringify([bike.addOns, !!bike.garage, bike.wheelStyle, bike.rims,
    bike.pattern, bike.words, bike.number, bike.glow, state, trim]) : undefined;
  const cached = look && cachedDistant(bike.id, look);
  if (cached) {
    attachTraffic(assembly, cached, materialColor, bike.id);
    return true;
  }
  const body = new BikePiece(lod),
    fork = new BikePiece(lod),
    crank = new BikePiece(lod);
  const front = new BikePiece(lod),
    rear = new BikePiece(lod);
  const axle = bike.wheelBase / 2;
  bikeFrame(body, fork, crank, bike, lod, state, trim);
  if (near) bikeTransfers(body, bike);
  if (state === "intact" && bike.glow && bike.glow !== "none") {
    const diamond = bike.body === "diamond";
    const strip = diamond ? fork.fixed : body.fixed;
    const z = diamond ? neckOf(bike)[2] : 0.03;
    const y = diamond ? neckOf(bike)[1] - 0.07 : bike.foot[1] - 0.052;
    for (const side of [-1, 1])
      strip.panel(
        side * (diamond ? 0.047 : 0.154),
        y,
        z,
        side > 0 ? "+x" : "-x",
        diamond ? 0.085 : 0.38,
        0.023,
        bike.glow
      );
  }
  cycleWheel(front, bike, axle, lod);
  cycleWheel(rear, bike, -axle, lod);
  const pieces = [body, fork, crank, front, rear];
  const luggage = bike.addOns.includes("topBox") ? new BikePiece(lod) : null;
  if (luggage) {
    luggageCase(luggage, bike, bike.garage && lod === "mid" ? "far" : lod, state);
    pieces.push(luggage);
  }
  if (!near) {
    const reflector = bike.class === "bicycle" && state !== "intact" ? 2 : 0;
    let vertices = reflector * 3;
    for (const piece of pieces) {
      vertices += piece.lit.mark() + piece.paint.mark() + piece.trim.mark() + piece.fixed.mark();
      for (const lamp of piece.lamps.values()) vertices += lamp.mark();
    }
    if (vertices > (lod === "mid" ? 599 : 124) * 3) return false;
  }
  // The bent fork exposes dull steel below the crushed headlamp.
  if (state === "dented") fork.lit.shadeFrom(0, (_x, y) => 0.48 + 0.24 * Math.min(1, y));
  deformBikePieces(pieces, bike, state);
  if (!near) {
    attachTraffic(assembly, trafficBike(pieces, bike, state, trim), materialColor, bike.id, look);
    return true;
  }
  function pivot(name: string, point: Vec3, parent = assembly.root, parentPoint: Vec3 = origin) {
    const world = displaced(bike, state, point),
      base = displaced(bike, state, parentPoint);
    return assembly.part(name, parent, world[0] - base[0], world[1] - base[1], world[2] - base[2]);
  }
  const main = assembly.part("body", assembly.root, ...displaced(bike, state, origin));
  const neck = neckOf(bike),
    steering = pivot("fork", neck, main);
  const crankPoint = bike.crank ?? origin;
  const chainring = bike.crank ? pivot("crank", crankPoint, main) : main;
  const points: Record<string, { position: Vec3; facing: Vec3; size: number }[]> = {};
  // Even an empty lamp circuit remains addressable after its lens breaks.
  if (state !== "intact") {
    assembly.part("head", steering).userData.circuit = "head";
    points.head = [];
  }
  function mount(piece: BikePiece, target: Group, point: Vec3) {
    const at = displaced(bike, state, point);
    for (const shape of [piece.lit, piece.paint, piece.trim, piece.fixed, ...piece.lamps.values()])
      shape.transformFrom(0, -at[0], -at[1], -at[2]);
    assembly.lit(target, piece.lit);
    if (!piece.paint.empty) assembly.paint(target, piece.paint, materialColor, 0.28, 0.1);
    if (!piece.trim.empty) {
      const mesh = assembly.paint(target, piece.trim, state === "wrecked" ? burnt : trim, 0.28, 0.1)!;
      mesh.name = "trim";
      mesh.geometry.userData.batchTrim = true;
    }
    if (!piece.fixed.empty) assembly.unlit(target, piece.fixed)!.userData.fixedLens = true;
    for (const [name, shape] of piece.lamps) {
      const part = assembly.part(assembly.parts[name] ? target.name + "-" + name : name, target);
      part.userData.circuit = name;
      assembly.light(part, shape, daylightLens[name].off);
    }
    for (const flare of piece.points) {
      const normals = piece.lamps.get(flare.name)!.normals;
      const index = flare.normalOffset;
      (points[flare.name] ??= []).push({
        position: displaced(bike, state, flare.position),
        facing: [normals[index], normals[index + 1], normals[index + 2]],
        size: flare.size
      });
    }
  }
  mount(body, main, origin);
  if (luggage) mount(luggage, pivot("roofGear", origin, main), origin);
  mount(fork, steering, neck);
  if (bike.crank) mount(crank, chainring, crankPoint);
  for (const [name, piece, z, parent, centre] of [
    ["wheelFront", front, axle, steering, neck],
    ["wheelRear", rear, -axle, main, origin]
  ] as const) {
    const axlePoint: Vec3 = [0, bike.wheelRadius, z];
    const wheel = pivot(name, axlePoint, parent, centre),
      tire = new Group();
    tire.name = "tire";
    wheel.add(tire);
    mount(piece, tire, axlePoint);
  }
  main.userData.flarePoints = points;
  riderSockets(bike, steering, chainring, main, state, neck, crankPoint, assembly);
  return assembly.triangles <= 2249;
}
const classes = [...new Set(bikes.map((bike) => bike.class))],
  styles = [...new Set(bikes.map((bike) => bike.style))];
export const { info, create } = defineAsset({
  id: "vehicle-two-wheeler",
  title: "City Two-Wheeler",
  summary: "Two wheels with an articulated fork, saddle, grips and foot supports.",
  tags: ["city", "vehicle", "two-wheeler"],
  roughness: 0.42,
  metalness: 0.09,
  parameters: {
    ...garageControls(true),
    paint: lookControls.paint,
    secondary: lookControls.secondary,
    pattern: lookControls.pattern,
    rims: lookControls.rims,
    number: lookControls.number,
    glow: lookControls.glow,
    wheels: sel("Wheels", "cast", ["wire", "cast", "disc"]),
    class: sel("Vehicle class", "motorbike", classes),
    style: sel("City style", "american", styles),
    variant: num(
      "Variant",
      1,
      1,
      Math.max(...bikes.map((bike) => Number(bike.id.split("/")[2]))),
      1,
      "variation"
    ),
    lod: sel("Detail", "near", lods),
    damage: sel("Damage", "intact", damages),
    paintColor: col("Body paint", bikes[0].paints[0]),
    trimColor: col("Second colour", bikes[0].trim)
  },
  panelText,
  defaults(values, changed, touched) {
    const bike = selectRecord(
      bikes,
      String(values.class),
      String(values.style),
      Number(values.variant),
      changed.has("style") && !changed.has("class")
    );
    garageDefaults(bike, values, touched);
    if (!touched.has("paint")) values.paint = touched.has("paintColor") ? values.paintColor : bike.paints[0];
    if (!touched.has("secondary")) values.secondary = touched.has("trimColor") ? values.trimColor : bike.trim;
    if (!touched.has("pattern")) values.pattern = bikeFinishes[bike.id][0];
    values.style = bike.style;
    values.class = bike.class;
    if (!touched.has("paintColor")) values.paintColor = bike.paints[0];
    if (!touched.has("trimColor")) values.trimColor = bike.trim;
  },
  build(assembly, v, touched) {
    const record = selectRecord(bikes, String(v.class), String(v.style), Number(v.variant));
    const [, word, plate] = bikeFinishes[record.id];
    const bike = {
      ...garageDesign(record, touched.has("wheels") ? { ...v, wheelStyle: v.wheels } : v),
      pattern: String(v.pattern),
      words: String(v.words ?? word),
      number: touched.has("number") ? (v.number === "none" ? "" : String(v.number)) : plate,
      rims: String(v.rims),
      glow: String(v.glow)
    };
    const lod = v.lod as Lod;
    const build = (model: Bike) =>
      construct(assembly, model, lod, v.damage as Damage, String(v.paint), String(v.secondary));
    if (!build(bike)) {
      if (assembly.triangles) assembly.dispose();
      if (!build({ ...bike, compact: true })) throw new RangeError("Two-wheeler exceeds its triangle budget: " + bike.id);
    }
  }
});

function deformBikePieces(pieces: BikePiece[], bike: Bike, state: Damage) {
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    normal = new Vector3();
  for (const piece of pieces) {
    if (state === "wrecked") piece.lit.shadeFrom(0, (x, y, z) => 0.56 + 0.19 * Math.cos(z * 16 + y * 7));
    if (state !== "intact") {
      for (const shape of [piece.lit, piece.paint, piece.trim, piece.fixed, ...piece.lamps.values()]) {
        const p = shape.positions;
        for (let i = 0; i < p.length; i += 3) {
          const point = displaced(bike, state, [p[i], p[i + 1], p[i + 2]]);
          p[i] = point[0];
          p[i + 1] = point[1];
          p[i + 2] = point[2];
        }
        for (let i = 0; i < p.length; i += 9) {
          Triangle.getNormal(a.fromArray(p, i), b.fromArray(p, i + 3), c.fromArray(p, i + 6), normal);
          for (let j = i; j < i + 9; j += 3) normal.toArray(shape.normals, j);
        }
      }
    }
  }
}

function trafficBike(
  pieces: BikePiece[],
  bike: Bike,
  state: Damage,
  trim: string
) {
  const lit = new Shape(),
    paint = new Shape(),
    lamps = new Shape();
  const ranges: Partial<Record<Lamp, [number, number]>> = {};
  const tint = new Color(state === "wrecked" ? burnt : trim);
  for (const piece of pieces) {
    for (let i = 0; i < piece.trim.colors.length; i += 3) {
      piece.trim.colors[i] *= tint.r;
      piece.trim.colors[i + 1] *= tint.g;
      piece.trim.colors[i + 2] *= tint.b;
    }
    append(lit, piece.trim);
    append(lamps, piece.fixed);
    append(lit, piece.lit);
    append(paint, piece.paint);
  }
  if (bike.class === "bicycle" && state !== "intact") {
    // The fixed red rear reflector is the only unlit surface on a damaged bicycle.
    const at = displaced(bike, state, reflectorCentre(bike));
    lamps.panel(...at, "-z", 0.076, 0.05, "#b13f36");
  }
  const shades: number[] = Array(lamps.mark() / 3).fill(1);
  for (const name of bikeLamps(bike)) {
    const start = lamps.mark();
    for (const piece of pieces) {
      const shape = piece.lamps.get(name);
      if (shape) append(lamps, shape);
    }
    ranges[name] = [start, lamps.mark() - start];
    const c = new Color(daylightLens[name].off);
    for (let i = start * 3; i < lamps.colors.length; i += 3) {
      const gain = lamps.colors[i];
      if (i % 9 === 0) shades.push(gain);
      lamps.colors[i] = c.r * gain;
      lamps.colors[i + 1] = c.g * gain;
      lamps.colors[i + 2] = c.b * gain;
    }
  }
  return { lit, paint, lamps, ranges, shades };
}

function riderSockets(
  bike: Bike,
  steering: Group,
  chainring: Group,
  main: Group,
  state: Damage,
  neck: Vec3,
  crankPoint: Vec3,
  assembly: Assembly
) {
  for (const [name, point] of Object.entries(bikeSockets(bike))) {
    const grip = name.startsWith("steer"),
      pedal = !!bike.crank && name.startsWith("foot");
    const parent = grip ? steering : pedal ? chainring : main;
    const base = displaced(bike, state, grip ? neck : pedal ? crankPoint : origin);
    const p = displaced(bike, state, point);
    if (pedal) {
      const nameSuffix = name.slice("foot".length);
      const platform = assembly.part(
        "pedal" + nameSuffix,
        parent,
        p[0] - base[0],
        p[1] - base[1] - 0.017,
        p[2] - base[2]
      );
      const tread = new Shape();
      tread.box(0, 0, 0, 0.102, 0.034, 0.075, "#252c32");
      assembly.lit(platform, tread);
      assembly.socket(name, 0, 0.017, 0, platform);
    } else assembly.socket(name, p[0] - base[0], p[1] - base[1], p[2] - base[2], parent);
  }
}
