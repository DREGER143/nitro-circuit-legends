// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/boxy.ts.
import { busBody } from "./car-config";
import { tailpipe } from "./tailpipe";
import { serviceBody } from "./service-body";
import { keiVanBay } from "./kei-van";
import { loadBody } from "./work-bodies";
import { LOOKS } from "./livery-paint";
import { roundLamps } from "./round-lamps";
import { bodyProfile } from "./profile";
import { voxelGrid } from "./model";
import { RECIPES } from "./recipes";
import { P, SPOILER_PART, hardwareParts } from "./parts";
import type { Grid, Point } from "./baker";
import { detailedTrafficEnds, type VehicleClass } from "./car-config";

export interface Face {
  points: Point[];
  normal: Point;
  mount: string;
  part?: number;
  shade?: number;
  insidePane?: boolean;
  print?: Grid;
  lampGroup?: string;
  podLens?: boolean;
  destinationBoard?: boolean;
  window?: "side" | "rear" | "windscreen";
}
type Fittings = Pick<ReturnType<typeof voxelGrid>, "boxes" | "recipe" | "sx" | "sy" | "sz">;
const fittingCache = new Map<string, Fittings>();
function fittings(cls: VehicleClass) {
  const key = [cls.id, cls.roof, cls.omitMirrors, cls.emptyBed].join("/");
  let fitting = fittingCache.get(key);
  if (!fitting) {
    const { boxes, recipe, sx, sy, sz } = voxelGrid(cls);
    fitting = { boxes, recipe, sx, sy, sz };
    fittingCache.set(key, fitting);
  }
  return fitting;
}
export function loft(
  cls: VehicleClass,
  options: { damaged?: boolean; spoiler: boolean; lightBar: boolean; roofRack?:boolean; detail?: "mid" | "far"; displayDetail?: "mid" | "far" },
  face: (f: Face) => void
) {
  const B = bodyProfile(cls),
    S = B.S,
    grid = fittings(cls);
  const fixedBed = grid.recipe.bed && cls.fixedBed;
  const rearDeckMount = fixedBed ? "body" : cls.tailgate ? "tailgate" : "bootLid";
  const { length: L, wheelRadius: r, door } = cls;
  const arch = Math.max(r * RECIPES[cls.recipe].archScale + 0.01, r + 0.035);
  const axle = cls.wheelbase / 2;
  const doorMount = (z: number, side: number) => {
    if (cls.openings) return cls.openings.find(d => d.side === -side && -z < d.front && -z > d.rear)?.name ?? "body";
    const suffix = side < 0 ? "L" : "R";
    if (-z < door.front && -z > door.split) return "doorF" + suffix;
    if (door.rear !== undefined && -z < door.split && -z > door.rear) return "doorR" + suffix;
    return "body";
  };
  const near = !options.detail,
    far = options.detail === "far";
  const flatUndertray = cls.look === "icecream" || (!near && options.damaged) ||
    (options.detail === "mid" && (cls.pattern || cls.fittedDoors));
  const beams = LOOKS[cls.look].roundBeams;
  if (beams) roundLamps(B, beams, !near, face, far || (!near && !!cls.words));
  const ends = [-L / 2, -0.47 * L, -0.43 * L, 0.43 * L, 0.47 * L, L / 2];
  const stations = new Set(
    near
      ? [...ends, ...cls.cab.map((z) => -z), -door.front, -door.split, -(door.rear ?? door.split)]
      : [-L / 2, -cls.cab[3], -cls.cab[0], L / 2]
  );
  if (!cls.compactDetail && options.detail === "mid" && (cls.words?.length ?? 0) <= 6) {
    stations.add(-L * 0.45);
    stations.add(L * 0.45);
  }
  if (!cls.compactDetail && options.detail === "mid" && !options.damaged && detailedTrafficEnds(cls)) {
    for (const z of ends) stations.add(z);
  }
  for (const z of [-axle, axle])
    for (const f of far ? [] : near ? (cls.compactDetail ? [-1,0,1] : cls.recipe === "icecream" ? [-1,-0.7,0,0.7,1] : [-1, -0.83, -0.5, 0, 0.5, 0.83, 1]) : !cls.compactDetail && !options.damaged && detailedTrafficEnds(cls) ? [-1, -0.7, 0, 0.7, 1] : [-1, 0, 1]) stations.add(z + f * arch);
  const doorEdges = cls.openings?.flatMap(d => [d.front, d.rear]) ?? [];
  if (near) for (const z of doorEdges) stations.add(-z);
  if (!far && (grid.recipe.bed || cls.recipe === "tanker" || cls.loadRoof)) stations.add(B.zOf(S.deckU));
  const zs = [...stations].sort((a, b) => a - b).filter((z, i, a) => !i || z - a[i - 1] > 0.0001);
  function section(z: number, side: number, inArch: boolean) {
    const u = (-2 * z) / L,
      hw = B.halfW(Math.max(-0.985, Math.min(0.985, u))),
      top = B.top(u),
      floor = B.bottom(u);
    const dz = Math.abs(Math.abs(z) - axle);
    const base = inArch ? Math.min(top - 0.025, r + Math.sqrt(Math.max(0, arch * arch - dz * dz))) : floor;
    const chamfer = far ? 0 : Math.min(S.shoulder, top - base - 0.012);
    return { hw, top, floor, base, chamfer, x: side * hw, xt: side * (hw - chamfer), z };
  }
  for (let i = 1; i < zs.length; i++) {
    const za = zs[i - 1],
      zb = zs[i],
      zm = (za + zb) / 2,
      u = (-zm * 2) / L;
    const insideArch = !far && Math.abs(Math.abs(zm) - axle) < arch;
    const deck = u > S.cabR && u < S.cabF;
    const mount = zm < -0.465 * L ? "bumperFront" : zm > 0.465 * L ? "bumperRear" : "body";
    for (const side of [-1, 1]) {
      const a = section(za, side, insideArch),
        b = section(zb, side, insideArch);
      const skin = doorMount(zm, side),
        body = skin === "body" ? mount : skin;
      const sa = !near ? a.base : Math.max(a.base, Math.min(door.sill, a.top - a.chamfer)),
        sb = !near ? b.base : Math.max(b.base, Math.min(door.sill, b.top - b.chamfer));
      face({
        points: [
          [a.x, a.base, za],
          [b.x, b.base, zb],
          [b.x, sb, zb],
          [a.x, sa, za]
        ],
        normal: [side, 0, 0],
        mount
      });
      face({
        points: [
          [a.x, sa, za],
          [b.x, sb, zb],
          [b.x, b.top - b.chamfer, zb],
          [a.x, a.top - a.chamfer, za]
        ],
        normal: [side, 0, 0],
        mount: body
      });
      face({
        points: [
          [a.x, a.top - a.chamfer, za],
          [b.x, b.top - b.chamfer, zb],
          [b.xt, b.top, zb],
          [a.xt, a.top, za]
        ],
        normal: [side, 0.8, 0],
        mount: body
      });
      if (near && body.startsWith("door")) {
        const innerA = a.x - side * 0.055,
          innerB = b.x - side * 0.055;
        face({
          points: [
            [innerA, sa, za],
            [innerB, sb, zb],
            [innerB, b.top - 0.045, zb],
            [innerA, a.top - 0.045, za]
          ],
          normal: [-side, 0, 0],
          mount: body,
          part: P.Interior
        });
        for (const [q, inner, low, sg] of [
          [a, innerA, sa, -1],
          [b, innerB, sb, 1]
        ] as const) {
          if (
            [door.front, door.split, door.rear, ...doorEdges].some(
              (station) => station !== undefined && Math.abs(station + q.z) < 0.0001
            )
          ) {
            const edge = q.z - sg * 0.0015;
            face({
              points: [
                [q.x, low, edge],
                [inner, low, edge],
                [inner, q.top - 0.045, edge],
                [q.x, q.top - q.chamfer, edge]
              ],
              normal: [0, 0, sg],
              mount: body,
              part: P.Interior
            });
          }
        }
      }
      if (insideArch && !(cls.compactDetail && !near)) {
        const inner = side * (cls.track / 2 - cls.wheelWidth / 2 - 0.025);
        face({
          points: [
            [a.x, a.base, za],
            [inner, a.base, za],
            [inner, b.base, zb],
            [b.x, b.base, zb]
          ],
          normal: [0, -1, 0],
          mount,
          part: P.Well
        });
        face({
          points: [
            [inner, a.floor, za],
            [inner, b.floor, zb],
            [inner, b.base, zb],
            [inner, a.base, za]
          ],
          normal: [side, 0, 0],
          mount,
          part: P.Well
        });
      }
      if (side < 0) continue;
      if (far && deck) continue;
      if (!deck)
        face({
          points: [
            [-a.xt, a.top, za],
            [a.xt, a.top, za],
            [b.xt, b.top, zb],
            [-b.xt, b.top, zb]
          ],
          normal: [0, 1, 0],
          mount: zm < 0 ? "bonnet" : rearDeckMount
        });
      if (flatUndertray) continue; // One flat undertray spans the traffic shell.
      const w = insideArch ? cls.track / 2 - cls.wheelWidth / 2 - 0.025 : a.hw;
      const w1 = insideArch ? w : b.hw;
      face({
        points: [
          [-w, a.floor, za],
          [w, a.floor, za],
          [w1, b.floor, zb],
          [-w1, b.floor, zb]
        ],
        normal: [0, -1, 0],
        mount,
        part: P.Well
      });
    }
  }
  if (flatUndertray) {
    const w = cls.track / 2 - cls.wheelWidth / 2, z = L * 0.45, y = B.floorY;
    face({ points: [[-w,y,-z], [w,y,-z], [w,y,z], [-w,y,z]], normal: [0,-1,0], mount: "body", part: P.Well });
  }
  for (const dir of [-1, 1]) {
    const z = (dir * L) / 2,
      a = section(z, 1, false);
    if (cls.rearLeaves && dir === 1 && near) {
      const low = a.floor + 0.15;
      face({points:[[-a.x,a.floor,z],[a.x,a.floor,z],[a.x,low,z],[-a.x,low,z]],normal:[0,0,dir],mount:"bumperRear"});
      for (const side of [-1,1]) {
        const x = side*a.x;
        face({points:[[0,low,z],[x,low,z],[x,a.top-a.chamfer,z],[side*a.xt,a.top,z],[0,a.top,z]],
          normal:[0,0,dir],mount:side<0 ? "doorRL" : "doorRR"});
      }
      continue;
    }
    face({
      points: [
        [-a.x, a.floor, z],
        [a.x, a.floor, z],
        [a.x, a.top - a.chamfer, z],
        [a.xt, a.top, z],
        [-a.xt, a.top, z],
        [-a.x, a.top - a.chamfer, z]
      ],
      normal: [0, 0, dir],
      mount: dir < 0 ? "bumperFront" : "bumperRear"
    });
  }
  const roofStations = [...new Set(near ? [...cls.cab,...doorEdges, door.front, door.split, door.rear ?? door.split] : cls.cab)]
    .sort((a, b) => a - b)
    .filter((z) => z >= cls.cab[0] && z <= cls.cab[3]);
  if (cls.cargoRise && cls.recipe === "townVan")
    roofStations.push(cls.door.split-.16,cls.door.split-.02);
  roofStations.sort((a,b) => a-b);
  function cabin(z: number) {
    const u = (2 * z) / L,
      hw = B.halfW(u) - grid.sx * RECIPES[cls.recipe].cabInset - 0.02;
    const riseOverLoad = cls.recipe === "townVan" && z < cls.door.split-.02
      ? (cls.cargoRise ?? 0) * Math.min(1,(cls.door.split-.02-z)/.14) *
        Math.min(1,(z-cls.cab[0])/(cls.cab[1]-cls.cab[0])) : 0;
    const top = Math.max(B.roof(u)+riseOverLoad, B.top(u) + 0.006);
    const belt = Math.min(B.beltY, B.top(u)) - 0.015;
    const rise = Math.min(1, (top - belt) / (B.H - belt));
    return { hw, roofWidth: hw * (1 - (1 - S.tumble) * rise), top, belt };
  }
  for (let i = 1; i < roofStations.length; i++) {
    const za = roofStations[i - 1],
      zb = roofStations[i],
      zm = (za + zb) / 2;
    const a = cabin(za),
      b = cabin(zb);
    const open = grid.recipe.openTop;
    if (open && zm < cls.cab[2]) continue;
    if (!open) for (const side of [-1, 1]) {
      face({
        points: [
          [side * a.hw, a.belt, -za],
          [side * b.hw, b.belt, -zb],
          [side * b.roofWidth, b.top, -zb],
          [side * a.roofWidth, a.top, -za]
        ],
        normal: [side, 0.1, 0],
        mount: doorMount(-zm, side),
        window: "side",
        ...(cls.recipe === "townVan" && zm < cls.door.split-.02 ? {
          window: undefined, part:P.Paint, print: cargoPanel(za,zb,options.detail)
        } : {})
      });
    }
    const window = zm < cls.cab[1] ? "rear" : zm > cls.cab[2] ? "windscreen" : undefined;
    const pane: Face = {
      points: [
        [-a.roofWidth, a.top, -za],
        [a.roofWidth, a.top, -za],
        [b.roofWidth, b.top, -zb],
        [-b.roofWidth, b.top, -zb]
      ],
      normal: [0, 1, window === "rear" ? 0.5 : window ? -0.5 : 0],
      mount: cls.tailgate && !fixedBed && window === "rear" ? "tailgate" : "body",
      part: window ? undefined : cls.contrastRoof ? P.Paint2 : cls.pattern === "twinStripes" && !far ? undefined : P.Paint,
      window
    };
    if ((cls.recipe === "tanker" || cls.loadRoof) && window === "rear") { face({...pane, window:undefined, part:P.Paint}); }
    else if (cls.rearLeaves && window === "rear") {
      const [a,b,c,d] = pane.points;
      const bottom: Point = [0,a[1],a[2]], top: Point = [0,d[1],d[2]];
      face({...pane,points:[a,bottom,top,d],mount:"doorRL"});
      face({...pane,points:[bottom,b,c,top],mount:"doorRR"});
    } else face(pane);
    if (open && window && !far) {
      face({ ...pane, insidePane: true, points: pane.points.map(([x,y,z]) => [x,y,z+0.012]),
        normal: [0,-1,0.5] });
    }
  }
  if (far && busBody(cls)) {
    const z = -cls.cab[2]-0.025, y = cls.height-0.23;
    face({points:[[-0.7,y,z],[0.7,y,z],[0.7,y+0.16,z],[-0.7,y+0.16,z]],normal:[0,0,-1],mount:"roofGear",part:P.Sign,destinationBoard:true});
  }
  if (cls.loadRoof) serviceBody(cls,options.displayDetail ?? options.detail ?? "near",face);
  loadBody(cls,far,face);
  if (cls.recipe === "keiVan" && near) keiVanBay(cls,face);
  // The recipe specifies small cell-aligned boxes. Omit their contacting bottom faces.
  for (const box of grid.boxes) {
    const fixture = box.kind === "roofFixture";
    if (cls.look === "tanker" && !box.kit && !fixture && box.kind !== "mirror" && box.part !== P.Exhaust &&
        box.y0 < B.S.deck*cls.height+0.06+2*Math.min(cls.width/2-0.2,1.05) &&
        !(box.part === P.Trim && box.y0 === B.S.deck * cls.height)) continue;

    if (cls.look === "icecream" && box.y0 >= cls.height && !box.kit && !fixture) continue;
    const spoiler = cls.spoiler ?? "wing";
    if (box.kit && (!options.spoiler || spoiler === "none" || box.part !== SPOILER_PART[spoiler])) continue;
    const roof = box.y0 >= cls.height - 0.001 && !box.kit && (fixture || cls.recipe !== "tanker");
    if (roof && cls.recipe === "taxi" && box.part === P.Sign && cls.roof !== "sign") continue;
    if (roof && box.part !== P.Sign && (cls.recipe === "police" || cls.look === "swat") && !options.lightBar) continue;
    if (roof && !fixture && cls.recipe === "suv" && !options.roofRack) continue;

    if (box.part === P.Interior) continue;
    if (far && box.kit && box.mirror) continue;
    // Keep protruding hardware as a single face at traffic distance.
    const silhouette = !near && (box.kind === "mirror" || box.part === P.Exhaust ||
      (far && (box.kind === "hatchLip" || box.z0 < -L / 2 || box.y1 > cls.height)));
    if (far && !roof && !box.kit && !silhouette) continue;
    const snap = (lo: number, hi: number, step: number, origin: number) => {
      if (cls.look === "tanker" || (box.kind && box.kind !== "mirror")) return [lo, hi];
      const a = Math.ceil((lo - origin) / step - 0.5),
        b = Math.floor((hi - origin) / step - 0.5) + 1;
      return b > a ? [origin + a * step, origin + b * step] : [lo, hi];
    };
    let [y0, y1] = snap(box.y0, box.y1, grid.sy, 0);
    if (roof && (cls.recipe === "police" || cls.look === "swat")) {
      y0 = box.y0;
      y1 = box.y1;
    }
    if (roof && !fixture && cls.recipe === "suv" && box.part === P.Trim) { y0 = y1; y1 += 0.045; }
    let [z0, z1] = snap(box.z0, box.z1, grid.sz, -L / 2);
    if (box.part === P.SpoilerA && !cls.loadRoof && !grid.recipe.bed && -2 * z0 / L < S.cabR) {
      // Cell snapping can lift a low lip clear of the boot. Seat it on the lofted deck.
      const thickness = y1 - y0;
      y0 = Math.min(y0, B.top(-(z0 + z1) / L) - .015);
      y1 = y0 + thickness;
    }
    if (box.kit && box.mirror) y0 = (cls.loadRoof ?? B.top((-2 * ((z0 + z1) / 2)) / L)) - 0.018;
    let [left, right] = snap(box.x0, box.x1, grid.sx, -cls.width / 2);
    if (box.kind === "mirror") {
      // Seat the housing on the front door shoulder, inside its hinge.
      const length = z1 - z0;
      z0 = Math.max(z0, -door.front + 0.015);
      z1 = z0 + length;
      const shoulder = section((z0 + z1) / 2, 1, false);
      const height = y1 - y0;
      left = Math.min(left, shoulder.xt - 0.015);
      y0 = shoulder.top - 0.025;
      y1 = y0 + height;
    }
    if (box.part === P.Exhaust) {
      const tuned = box.kind === "tailpipe";
      const bottom = tuned ? y0 : B.bottom(-1) - (cls.tailgate ? .065 : .03);
      // Keep the existing outlet station on older chassis with a measured rear overhang.
      const outlet = cls.tailgate ? .025 : cls.pattern || cls.look === "sports" ? -.075 : .075;
      const mouth = tuned ? z1 : L/2 + (S.recordCab ? -.035 : outlet);
      if (!near) {
        if (mouth > L/2) face({ points: [[left,bottom,mouth],[right,bottom,mouth],
          [right,bottom+.055,mouth],[left,bottom+.055,mouth]], normal:[0,0,1], mount:"body", part:P.Exhaust });
        continue;
      }
      tailpipe((left+right)/2,bottom,mouth,tuned ? .14 : .096,tuned ? .074 : .055,
        tuned || !!cls.tailgate,face);
      continue;
    }
    if (box.part === P.Sign && cls.roof === "sign") {
      left = -0.47;
      right = 0.47;
      y0 = cls.height;
      y1 = y0 + 0.31;
    }
    const part = box.kind === "mirror" && cls.mirrors ? hardwareParts[cls.mirrors] :
      box.kind === "mirror" && cls.look === "hotHatch" ? P.Paint2 : box.kit ? (box.mirror ? P.Trim : P.Paint2) : box.part;
    for (const flip of box.mirror ? [1, -1] : [1]) {
      const x0 = flip > 0 ? left : -right,
        x1 = flip > 0 ? right : -left;
      const mount = box.kind === "hatchLip" ? "tailgate" : roof
        ? "roofGear"
        : box.kit
          ? "bootLid"
          : box.kind === "mirror"
            ? doorMount((z0 + z1) / 2, flip)
            : "body";
      if (silhouette && !fixture && !box.kit) {
        face({points:[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0]],
          normal:[0,0,-1], mount, part});
        continue;
      }
      const flatFlap = !near && box.kind === "mudFlap";
      if (!flatFlap && !(far && (roof || box.kit))) for (const [x, dir] of [
        [x0, -1],
        [x1, 1]
      ])
        face({
          points: [
            [x, y0, z0],
            [x, y0, z1],
            [x, y1, z1],
            [x, y1, z0]
          ],
          normal: [dir, 0, 0],
          mount,
          part
        });
      for (const [z, dir] of [
        [z0, -1],
        [z1, 1]
      ]) {
        let endPart = part;
        if (box.kind === "mirror" && dir > 0) endPart = P.Chrome;
        if (box.kind === "drivingLamp" && dir < 0) endPart = P.Head;
        if (box.kind === "roofScoop" && dir < 0) endPart = P.Gloss;
        face({
          points: [
            [x0, y0, z],
            [x1, y0, z],
            [x1, y1, z],
            [x0, y1, z]
          ],
          normal: [0, 0, dir],
          mount,
          part: endPart,
          podLens: endPart === P.Head,
          lampGroup: endPart === P.Head ? "pod" + x0 : undefined
        });
      }
      if (!flatFlap && !(far && roof && part === P.Trim)) face({
        points: [
          [x0, y1, z0],
          [x1, y1, z0],
          [x1, y1, z1],
          [x0, y1, z1]
        ],
        normal: [0, 1, 0],
        mount,
        part
      });
    }
  }
}

// Pressed longitudinal ribs catch the light on the raised van sides.
function cargoPanel(rear: number, front: number, detail?: string): Grid {
  const width = Math.max(1,Math.round((front-rear)*16)), height = 14;
  const keys = new Uint16Array(width*height).fill(P.Paint*8+2);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    if (y===0 || y===height-1 || (detail!=="far" && [4,7,10].includes(y)))
      keys[y*width+x] = P.Paint*8+(y===0 ? 1 : 3);
  }
  return {width,height,keys};
}
