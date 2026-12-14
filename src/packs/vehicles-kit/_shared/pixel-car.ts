import { builtRoadBody } from './road-bodies';
import { streetCastings, streetCab, streetHeight, streetDie, hasStreetCasting } from './street-castings';
// Map the independent pixel loft into the pack's articulated surfaces and lamp channels.
import { lensCore } from "./pixel/lens-core";
import { Color, Vector3 } from "three";
import { keiVanPrint } from "./pixel/kei-van";
import { paneBays } from "./pixel/pane-bays";
import { collisionPaint, crushedNose, looseBumper } from "./pixel/damage";
import { Shape } from "./modeling";
import { type Damage, type Design, type Door, type Lamp, hasBenches, cabinFloor, shellCab, sill, track } from "./design";
import { externalSpareWheel, roofLadder, stepsAndRoofRails } from "./road-equipment";
import { cabinDeck, Surfaces } from "./body-surfaces";
import { bakePanel, bakeFace, type Point } from "./pixel/baker";
import { paintGrid } from "./pixel/paint-grid";
import { applyStockFinish } from "./pixel/stock-finish";
import { factory, unpackGrid } from "./pixel/factory";
import { buildLivery, liveryUV } from "./pixel/livery";
import { roofCone } from "./roof-cone";
import { bodyProfile } from "./pixel/profile";
import { loft, type Face } from "./pixel/boxy";
import { eachTextTexel, textWidth } from "./pixel/livery-font";
import { P } from "./pixel/parts";
import { wheelFaces } from "./pixel/wheel";
import { busBody, routeText, coachGlass, workEndPaint, detailedTrafficEnds, type VehicleClass } from "./pixel/car-config";

const fixed: Record<number, string> = {
  [P.Trim]: "#303135",
  [P.Gloss]: "#171e25",
  [P.Well]: "#1a1d20",
  [P.Chrome]: "#cbd0d0",
  [P.Grille]: "#23262a",
  [P.Silver]: "#afb7bc",
  [P.Exhaust]: "#899397",
  [P.Plate]: "#f5f4e9",
  [P.Interior]: "#373b40",
  [P.Amber]: "#cf955a",
  [P.Reflector]: "#f3d44b",
  [P.DecalRed]: "#ab3743",
  [P.Glass]: "#30363a"
};
const lampParts: Partial<Record<number, Lamp>> = {
  [P.Head]: "head",
  [P.Tail]: "brake",
  [P.Reverse]: "reverse",
  [P.Sign]: "roof",
  [P.BarBlue]: "beaconB",
  [P.BarRed]: "beaconA"
};
const frame = ([x, y, z]: Point): Point => [-x, y, -z];
const grey = [0.46, 0.73, 0.9, 0.96, 1];
// Damage deforms articulated tyres in place. All other callers only read the wheel.
const wheels = new Map<string, { finish: string; shape: Shape }>();
export function pixelWheel(design: Design, side: number, detail: "near" | "mid" | "far" = "near", segments = 10, mutable = false) {
  const key = [design.id, side, detail, segments, !!design.pixel.compactDetail].join("/");
  const finish = [design.pixel.rims, design.pixel.wheels].join("/");
  const previous = wheels.get(key);
  if (!mutable && previous?.finish === finish) return previous.shape;
  const shape = new Shape();
  // These stock utility tyres retain the measured rolling radius of the original hub.
  const radius = design.id === "truck/american/2" ? .455 : design.id === "bus/american/1" ? .495 : design.radius;
  wheelFaces(radius, design.tyre, side, (points, inside, color) => {
    for (let i = 2; i < points.length; i++) shape.tri(points[0], points[i - 1], points[i], inside, color);
  }, design.pixel.rims, segments, design.pixel.wheels, detail, design.pixel.compactDetail, design.pixel.whitewall, design.pixel.rimScale);
  if (!mutable) wheels.set(key, { finish, shape });
  return shape;
}
export function pixelClass(design: Design, doors: Door[]): VehicleClass {
  const front = doors.find((d) => d.name === "doorFL") ?? doors[0],
    rear = doors.find((d) => d.name === "doorRL" && d.side !== 0);
  return {
    ...design.pixel,
    id: design.id,
    die: streetDie(design.id),
    fixedBed: hasStreetCasting(design.id),
    omitMirrors: !!streetDie(design.id),
    emptyBed: design.id === "pickup/american/1",
    patrol: design.role === "police",
    destination: design.class === "bus" ? design.words : undefined,
    loadRoof: design.serviceRoof, cargoRise: design.cargoRise,
    rollBar: design.addOns.includes("rollBar"),
    tailgate: doors.some(d => d.name === "tailgate"),
    length: design.length,
    width: design.width,
    height: streetHeight(design),
    cab: streetCab(design, shellCab(design)),
    openings: design.pixel.fittedDoors ? doors.filter(d => d.side !== 0) : undefined,
    boxDoors: !!design.serviceRoof && design.addOns.includes("barnDoors") && design.role === "delivery",
    rearLeaves: design.addOns.includes("barnDoors") && !design.serviceRoof,
    seats: design.seats,
    wheelRadius: design.radius,
    wheelWidth: design.tyre,
    wheelbase: design.base,
    track: track(design),
    words: design.words,
    door: { front: front.front, split: front.rear, rear: rear?.rear, sill: sill(design) }
  };
}
// Keep recent working grids for repeated builds. Finished geometry no longer reads these texels.
const gridLimit = 12;
export const paintCache = new Map<string, { look: string; paint: ReturnType<typeof paintGrid> }>();
export function pixelBody(
  design: Design,
  damage: Damage,
  doors: Door[],
  body: Surfaces,
  panels: Map<string, Surfaces>,
  detail?: "mid" | "far"
) {
  if (builtRoadBody(design, doors, body, panels, damage, detail)) {
    if (detail !== 'far' && damage !== 'wrecked')
      for (const surface of [body,...panels.values()])
        for (const [circuit,shape] of Object.entries(surface.lights)) lensCore(shape,circuit === 'roof');
    if (!detail) for (const surface of [body, ...panels.values()]) measureFlares(surface);
    return;
  }
  const cls = pixelClass(design, doors);
  const combined = !!(cls.words && cls.number);
  const lettering = combined ? cls.number + (cls.roof === "sign" || (cls.compactDetail && detail) ? "" : " " + cls.words) : "";
  const plaqueW = textWidth(lettering) + 2;
  const plaque = {width:plaqueW, height:7, keys:new Uint16Array(plaqueW*7).fill(P.Gloss*8+2)};
  eachTextTexel(lettering,(x,y) => { plaque.keys[(y+1)*plaqueW+x+1] = P.Paint2*8+2; });
  const profile = bodyProfile(cls);
  const paintDetail = cls.coarsePrint && !detail ? "mid" : detail;
  const paintState = [detail ?? "near", Number(!!cls.compactDetail), Number(!!cls.coarsePrint),
    Number(paintDetail === "mid" && damage !== "intact")].join("/");
  const cacheKey = design.id + "/" + paintState;
  const look = JSON.stringify([cls.words, cls.pattern, cls.number]);
  let entry = paintCache.get(cacheKey);
  if (!entry || entry.look !== look) {
    const stock = factory[design.id];
    const packed = stock?.look === look ? stock.prints[paintState] : undefined;
    let paint;
    if (packed) {
      const { width, height, layout } = buildLivery(cls, false);
      paint = {layout, grid:{width, height, keys:unpackGrid(packed, width)}};
    } else {
      paint = paintGrid(combined ? {...cls, words:""} : cls, damage !== "intact", paintDetail);
      if ((cls.pattern || cls.number || cls.doorLettering) && detail !== "far")
        applyStockFinish(cls, paint.grid, paint.layout, detail === "mid");
      if (cls.recipe === "keiVan" && detail !== "far") keiVanPrint(paint.grid, paint.layout, detail === "mid");
    }
    entry = { look, paint };
  }
  paintCache.delete(cacheKey);
  paintCache.set(cacheKey, entry);
  if (paintCache.size > gridLimit) paintCache.delete(paintCache.keys().next().value!);
  const { layout } = entry.paint;
  const collision = damage !== "intact" && detail !== "far";
  const grid = collision ? { ...entry.paint.grid, keys: entry.paint.grid.keys.slice() } : entry.paint.grid;
  if (collision) collisionPaint(cls, grid, layout, damage === "wrecked", detail === "mid");
  const word = busBody(cls) ? routeText(cls) : design.words ?? (cls.recipe === "taxi" ? "TAXI" : ""),
    signW = Math.max(17, textWidth(word) + 2);
  const signGrid = { width: signW, height: 7, keys: new Uint16Array(signW * 7).fill(P.Sign * 8 + 4) };
  eachTextTexel(word, (x, y) => (signGrid.keys[(y + 1) * signW + x + 1] = P.Gloss * 8 + 2));
  const tint = cls.tint ?? "smoke";
  const paneColor = { clear: "#adc5cb", smoke: "#566772", dark: "#101820", limo: "#010102" }[tint];
  const paneGlint = { clear: "#d4e1e3", smoke: "#8395a0", dark: "#495c6f", limo: "#080a0d" }[tint];
  const headGroups = new Map<number, string>();
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), outward = new Vector3();
  const colors: Point[] = [];
  const roofPaint: [number, number][] = [], bonnetPaint: [number, number][] = [];
  const emit = (face: Face) => {
    if (!detail && damage === "wrecked" && face.mount === "doorFL") return;
    const surface = panels.get(face.mount) ?? body;
    const head = body.lights.head!;
    const headStart = head.positions.length;
    const paintStart = surface.paint.positions.length;
    const points = face.points.map(p => damage === "wrecked" ? crushedNose(frame(p), cls) : frame(p)),
      normal = frame(face.normal);
    const coachPane = face.window && coachGlass(cls) && detail !== "far";
    const projectedUV = () => {
      a.fromArray(face.points[0]); b.fromArray(face.points[1]); c.fromArray(face.points[2]);
      const projection = b.sub(a).cross(c.sub(a)).normalize();
      if (projection.dot(outward.fromArray(face.normal)) < 0) projection.negate();
      // Continue the end livery across the chamfer, even as its normal turns towards the sky.
      if (face.part === undefined && !face.window && Math.abs(face.normal[0]) === 1 &&
          face.points.every(p => Math.abs(p[2]) >= cls.length * 0.45)) {
        projection.set(0, 0, Math.sign(face.points[0][2]));
      }
      if (coachPane) {
        if (face.window === "side") projection.set(Math.sign(face.normal[0]),0,0);
        else projection.set(0,0,face.window === "rear" ? 1 : -1);
      }
      const endFacing = (!detail || (detail === "mid" && (detailedTrafficEnds(cls) || workEndPaint(cls) || (!!cls.pattern && !cls.words)))) && Math.abs(projection.z) > Math.max(Math.abs(projection.x), Math.abs(projection.y));
      const widthScale = endFacing ? cls.width / (2 * profile.halfW(projection.z < 0 ? 0.94 : -0.94)) : 1;
      return face.points.map(([x,y,z]) =>
        liveryUV(layout, x * widthScale, y, z, projection.x, projection.y, projection.z, [0, 0]));
    };
    if (!detail && face.window && !face.insidePane && !coachPane) surface.windows.push({ kind: face.window, corners: points });
    const finish = (key: number, point: readonly number[]) => {
      const part = Math.floor(key / 8);
      if (damage === "wrecked" && part === P.Glass && coachPane)
        return undefined;
      if (part === P.Missing) return undefined;
      const shade = grey[key % 8];
      const channel =
        part === P.Indicator ? (point[0] > 0 ? "indicatorLeft" : "indicatorRight") : lampParts[part];
      if (channel && !surface.lights[channel]) {
        const fixedLens = part === P.Sign ? "#db9c4a" : "#ad3338";
        return {buffer:surface.lit,color:new Color(fixedLens).toArray() as Point};
      }
      if (channel) {
        if (damage === "wrecked" || (collision && channel === "brake" && point[0] > 0 && point[2] < 0))
          return { buffer: surface.lit, color: [0.035, 0.04, 0.045] as Point };
        // The end lamps ride the chassis. Roof lamps ride their removable fixture.
        const mount = channel === "roof" && busBody(cls) ? panels.get("roofGear") ?? body :
          face.mount === "roofGear" ? surface : body;
        const buffer = mount.lights[channel];
        if (buffer) return { buffer, color: [shade, shade, shade] as Point };
      }
      if (part === P.Paint || part === P.Paint2 || part === P.SpoilerB)
        return {
          buffer: part === P.Paint ? surface.paint : surface.trim,
          color: [shade, shade, shade] as Point
        };
      return {
        buffer: part === P.Glass ? surface.glass : surface.lit,
        color: colors[key] ??= new Color(part === P.Glass ? (key % 8 === 4 ? paneGlint : paneColor) : fixed[part] ?? fixed[P.Trim]).multiplyScalar(shade).toArray() as Point
      };
    };
    if (damage === "wrecked" && cls.style === "townBus" && face.mount === "bonnet") {
      // The short cowl folds into a single metal panel below the windscreen.
      bakeFace(points, [], normal, grid, finish, P.Well * 8 + 2);
    } else if (face.print) {
      const w = face.print.width-.01, h = face.print.height-.01;
      const start = surface.glass.positions.length;
      bakeFace(points, [[.01,.01],[w,.01],[w,h],[.01,h]], normal, face.print,
        (key,p) => damage === "wrecked" && (key >> 3) === P.Glass ? undefined : finish(key,p));
      if (!detail) for (const corners of paneBays(surface.glass.positions,start,false))
        surface.windows.push({kind:"rear",corners});
    } else if (face.destinationBoard) {
      if (detail === "mid" && word)
        bakeFace(points, [[signW-.01,.01],[.01,.01],[.01,6.99],[signW-.01,6.99]], normal, signGrid, finish);
      else bakeFace(points, [], normal, grid, finish, P.Sign*8+2);
    } else if (
      detail !== "far" && !(detail && cls.coarsePrint && word.length > 5) &&
      design.addOns.includes("roofSign") && face.part === P.Sign &&
      face.normal[2] !== 0 &&
      !(detail && (word.length > 5 || damage !== "intact") && normal[2] > 0)
    ) {
      const uvSign = points.map(([x, y]): [number, number] => [
        0.01 + (0.5 + (x * normal[2]) / 0.94) * (signW - 0.02),
        0.01 + ((y - cls.height) / 0.31) * 6.98
      ]);
      bakeFace(points, uvSign, normal, signGrid, finish);
    } else if (detail !== "far" && (face.part === P.BarRed || face.part === P.BarBlue) && normal[2] !== 0) {
      const part = face.part;
      const keys = new Uint16Array([part * 8 + 1, part * 8 + 4, part * 8 + 1]);
      bakeFace(
        points,
        [
          [0.01, 0.1],
          [2.99, 0.1],
          [2.99, 0.9],
          [0.01, 0.9]
        ],
        normal,
        { width: 3, height: 1, keys },
        finish
      );
    } else if (face.podLens) {
      const lens = P.Head * 8 + 2, core = P.Head * 8 + 4, bezel = P.Gloss * 8 + 2;
      const keys = detail ? [lens, lens, core, lens] : [
        bezel,lens,lens,bezel, lens,lens,lens,lens,
        lens,core,core,lens, bezel,lens,lens,bezel
      ];
      const size = detail ? 2 : 4, end = size - 0.01;
      bakeFace(points, [[0,0],[end,0],[end,end],[0,end]], normal,
        { width: size, height: size, keys: new Uint16Array(keys) }, finish);
    } else if (face.window && detail === "far") {
      bakeFace(points, [], normal, grid, finish, P.Glass * 8 + 1);
    } else if (coachPane) {
      const start = surface.glass.positions.length;
      bakeFace(points,projectedUV(),normal,grid,finish);
      if (face.window === "windscreen" && busBody(cls) && textWidth(word) > 24 && shellDetail !== "far") {
        // Long destinations use finer lettering within the same physical board.
        const top = Math.floor((cls.height - .08) * 16);
        const boardUV = points.map(([x,y]): [number,number] => [signW * (.5 + x / 1.56), y * 16 - top + 7]);
        const skin = points.map(([x,y,z]): Point => [x,y,z + .003]);
        bakePanel(skin, boardUV, normal, signGrid, finish);
      }
      if (!detail && face.window) for (const corners of paneBays(surface.glass.positions,start,face.window === "side"))
        surface.windows.push({kind:face.window,corners});
    } else if (face.window) {
      const side = face.window === "side";
      const width = cls.compactDetail && detail ? 8 : 24, height = cls.compactDetail && detail ? 5 : 12, keys = new Uint16Array(width * height);
      const [rear, roofRear, roofFront, front] = cls.cab;
      const z0 = -face.points[0][2], z1 = -face.points[1][2];
      const paneHeight = ((points[2][1] - points[1][1]) + (points[3][1] - points[0][1])) / 2;
      const frameRows = side ? Math.max(1, Math.round(0.055 * height / Math.max(0.05, paneHeight))) : 1;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const z = z0 + (z1 - z0) * (x + 0.5) / width;
          const cap = side && z >= roofRear && z <= roofFront ? 2 : 0;
          const pillar = side && (Math.abs(z - cls.door.split) < 0.08 ||
            Math.min(z - rear, front - z) < 0.055);
          const border = pillar || y < frameRows || y >= height - cap - frameRows ||
            (!side && (x === 0 || x === width - 1));
          const part = y >= height - cap ? (cls.contrastRoof ? P.Paint2 : P.Paint) : border ? P.Gloss : P.Glass;
          if (damage === "wrecked" && part === P.Glass) {
            const tooth = [3, 1, 5, 2, 4, 1][Math.floor(x / 4)];
            keys[y * width + x] = (y < tooth ? P.Gloss : P.Missing) * 8 + 1;
            continue;
          }
          keys[y * width + x] = part * 8 + (part === P.Glass && y === height - cap - frameRows - 2 ? 4 : 2);
        }
      }
      const corners: [number, number][] = side ?
        [[0.01, 0.01], [width-.01, 0.01], [width-.01, height-.01], [0.01, height-.01]] :
        points.map(([, y], i) => [i === 0 || i === 3 ? 0.01 : width-.01,
          Math.max(0.01, Math.min(height-.01, height * (y - profile.beltY) / (cls.height - profile.beltY)))]);
      bakeFace(points, corners, normal, { width, height, keys }, finish);
    } else {
      bakeFace(points, face.part === undefined ? projectedUV() : [], normal, grid, finish, face.part === undefined ? undefined : face.part * 8 + (face.shade ?? 2));
    }
    if (combined && detail !== "far" && face.part === undefined && !face.window && Math.abs(face.normal[0]) === 1 && face.normal[1] === 0) {
      const zMid = (cls.door.front + cls.door.split) / 2;
      const span = Math.min(cls.door.front-cls.door.split-0.10, plaqueW * .064);
      const height = Math.min(.39, span * 7 / plaqueW);
      const base = Math.max(cls.door.sill+.025, profile.beltY-height-.12);
      const labelUV = face.points.map(([,y,z]): [number,number] =>
        [plaqueW*(.5-(z+zMid)*face.normal[0]/span), 7*(y-base)/height]);
      const skin = points.map(([x,y,z]): Point => [x+normal[0]*.003,y,z]);
      bakePanel(skin,labelUV,normal,plaque,finish);
    }
    if (detail === "far" && face.part === P.Paint && face.normal[1] === 1 && surface.paint.positions.length > paintStart)
      roofPaint.push([paintStart, surface.paint.positions.length - paintStart]);
    if (detail === "far" && face.mount === "bonnet" && face.normal[1] === 1 && surface.paint.positions.length > paintStart)
      bonnetPaint.push([paintStart, surface.paint.positions.length - paintStart]);
    if (!detail && face.lampGroup) {
      for (let i = headStart; i < head.positions.length; i += 9) headGroups.set(i, face.lampGroup);
    }
  };
  const keepArches = profile.S.recordCab && !cls.coarsePrint;
  const shellDetail = cls.compactDetail && detail === "mid" && !keepArches ? "far" : detail;
  loft(cls, { detail: shellDetail, displayDetail: detail, damaged: damage !== "intact", spoiler: design.addOns.includes("spoiler"), roofRack:design.addOns.includes("roofRack"), lightBar: design.addOns.includes("lightBar") }, emit);
  // A plain distant shell keeps a second-colour roof when its fine factory stripe disappears.
  if (detail === "far" && body.trim.empty) {
    for (const [start, length] of (roofPaint.length ? roofPaint : bonnetPaint).reverse())
      for (const key of ["positions","normals","colors"] as const)
        body.trim[key].push(...body.paint[key].splice(start,length));
  }
  if (damage !== "intact") {
    // The outer strip carries all four bumper extremes, even on the far shell.
    const bumper = (face: Face) => { if (detail !== "far" || face.normal[2]) emit(face); };
    looseBumper(cls, true, damage === "wrecked", bumper);
    if (damage === "wrecked") looseBumper(cls, false, true, bumper);
  }
  const simpleFittings = cls.compactDetail || detail === "far" || (detail === "mid" && (!!cls.pattern || !!cls.number || (design.words?.length ?? 0) > 6));
  if (design.addOns.includes("roofCone") && damage !== "wrecked")
    roofCone((panels.get("roofGear") ?? body).lit, design.height, design.split, detail ?? "near");
  stepsAndRoofRails(cls.recipe === "suv" ? {...design,addOns:design.addOns.filter(a => a !== "roofRack")} : design, simpleFittings, body, panels.get("roofGear") ?? body);
  if (design.addOns.includes("ladder"))
    roofLadder(design, design.length/2, !!detail || simpleFittings, panels.get("roofGear") ?? body);
  externalSpareWheel(design, name => panels.get(name) ?? body, design.length / 2, !detail, simpleFittings);
  if (design.addOns.includes("bullBar")) {
    const front = design.length / 2 + 0.055;
    if (detail === "far") body.lit.panel(0, design.nose - 0.14, front + 0.0425, "+z", design.width * 0.65, 0.075, "#a9b3b5");
    else body.lit.box(0, design.nose - 0.14, front, design.width * 0.65, 0.075, 0.085, "#a9b3b5", true);
  }
  // The swept bus tail puts the lamp clusters below the rear-glass print at traffic detail.
  if (cls.id === "bus/american/1" && damage !== "wrecked") {
    for (const circuit of ["brake","reverse"] as const) {
      const shape = body.lights[circuit];
      if (!shape?.empty) continue;
      const y = circuit === "brake" ? .90 : .74;
      for (const side of [-1,1]) {
        shape.panel(side*.76,y,-cls.length*.5-.004,"-z",.275,.129,"#b6b6b6");
        shape.panel(side*.76,y,-cls.length*.5-.006,"-z",.12,.071,"#ffffff");
      }
    }
  }
  if (!detail) {
    const floor = cabinFloor(design),
      x = design.width * 0.44;
    const [rear, , , front] = design.cab;
    body.lit.quad(
      [x, floor, front],
      [-x, floor, front],
      [-x, floor, rear],
      [x, floor, rear],
      [0, 0, 0],
      hasBenches(design) ? cabinDeck : "#32383d"
    );
    for (const surface of [body, ...panels.values()]) measureFlares(surface, surface === body ? headGroups : undefined);
  }
  if (cls.rollBar) {
    const roof = panels.get("roofGear") ?? body;
    const y = cls.height + .252, z = cls.cab[0] - .15;
    for (const x of [-.47, -.16, .16, .47]) {
      if (damage === "wrecked") {
        if (x < 0) roof.lit.box(x, y-.027, z, .175, .112, .11, "#363d40");
        continue;
      }
      if (detail) roof.lit.panel(x, y, z, "-z", .216, .157, "#24292c");
      if (detail === "far") continue;
      if (!detail) roof.lit.box(x, y, z, .216, .157, .12, "#24292c");
      const lens = roof.lights.head!;
      for (const band of [-1,0,1]) {
        const mark = lens.mark();
        lens.panel(x+band*.173/3, y, z+.062, "+z", .173/3, .11, "#ffffff");
        lens.shadeFrom(mark, () => band ? .7 : 1);
      }
      roof.flare("head", [x,y,z+.065], [0,0,1], .18);
    }
  }
  if (detail !== "far" && damage !== "wrecked") for (const surface of [body,...panels.values()])
    for (const [circuit, shape] of Object.entries(surface.lights))
      lensCore(shape, circuit === "roof");
  streetCastings(design, body, panels, detail);

}

// Weight each lens triangle by area. Split the end and side faces of a wraparound lamp.
function measureFlares(surface: Surfaces, headGroups?: Map<number, string>) {
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    edge = new Vector3(),
    centroid = new Vector3();
  for (const [name, shape] of Object.entries(surface.lights)) {
    if (surface.flarePoints[name as Lamp]?.length) continue;
    const groups = new Map<string, { centre: Vector3; area: number; facing: Point }>();
    for (let i = 0; i < shape.positions.length; i += 9) {
      a.fromArray(shape.positions, i);
      b.fromArray(shape.positions, i + 3);
      c.fromArray(shape.positions, i + 6);
      centroid.copy(a).add(b).add(c).divideScalar(3);
      const normal = edge.subVectors(b, a).cross(c.sub(a));
      const area = normal.length() * 0.5;
      if (Math.abs(normal.y) > Math.max(Math.abs(normal.x), Math.abs(normal.z)) || area === 0) continue;
      const facing: Point =
        Math.abs(normal.z) > Math.abs(normal.x) ? [0, 0, Math.sign(normal.z)] : [Math.sign(normal.x), 0, 0];
      const groupName = name === "head" ? headGroups?.get(i) : undefined;
      const id = groupName ?? [Math.sign(centroid.x), Math.sign(centroid.z), ...facing].join("/");
      let group = groups.get(id);
      if (!group) {
        group = { centre: new Vector3(), area: 0, facing };
        groups.set(id, group);
      }
      group.centre.addScaledVector(centroid, area);
      group.area += area;
    }
    for (const { centre, area, facing } of groups.values()) {
      surface.flare(
        name as Lamp,
        centre.divideScalar(area).toArray(),
        facing,
        Math.max(0.08, Math.min(0.4, Math.sqrt(area)))
      );
    }
  }
}

// Four bevelled sill strips form one unlit ring. The edge faces out and slightly up.
export function underglow(shape: Shape, design: Design, damage: Damage) {
  const color = design.pixel.glow;
  if (!color || color === "none") return;
  const x = design.width * 0.495, z = design.length * 0.451;
  const y = Math.max(0.11, design.clearance - 0.025) - (damage === "wrecked" ? 0.15 : 0);
  const corners: Point[] = [[x,y,z],[-x,y,z],[-x,y,-z],[x,y,-z]];
  const lip = ([x,y,z]: Point): Point => [x*.98,y+.046,z*.98];
  corners.forEach((a,i) => {
    const b = corners[(i+1)%4];
    shape.quad(a,b,lip(b),lip(a),[0,y-0.08,0],color);
  });
}
