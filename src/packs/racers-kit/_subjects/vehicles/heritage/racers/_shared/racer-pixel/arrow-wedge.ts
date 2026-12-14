import { type Assembly, type Part, type Section, type V, trim } from "../modeling";
import { bodywork, casting, hatch, Ink, panel, type Brush, type Style } from "./panels";
import type { TexelCanvas } from "../../../vehicles/_shared/pixel/canvas";
import { rearFace, rearNumber, tailLamp } from "./rear";

// The broad, clipped point leaves enough frontal area for a four-light visor.
export const arrowNose: Section[] = [
  [0.62, 0, 1.36, 0.48, 0.83],
  [0.95, 0, 1.31, 0.47, 0.8],
  [2.02, 0, 0.76, 0.403, 0.603],
];

export const arrowDeck: Brush = (c, face, k) => {
  if (face === "front") {
    c.rect(0, c.w, 0, c.h, Ink.Shadow);
    if (c.h < 4) {
      for (let lamp=0; lamp<4; lamp++) {
        const x=Math.floor(c.w*(0.1+lamp*0.22));
        c.rect(x,x+Math.max(1,Math.floor(c.w*0.14)),c.h-1,c.h,Ink.Hot,2.4);
      }
      return;
    }
    const mid = Math.floor(c.h * 0.45);
    for (let i = 0; i < 4; i++) {
      const x = Math.floor(c.w * (0.09 + i * 0.22));
      const end = Math.ceil(c.w * (0.24 + i * 0.22));
      c.rect(x, end, mid, c.h - 1, Ink.Gold);
      c.rect(x + 1, end, mid + 1, c.h - 1, Ink.Hot, 2.4);
    }
    c.rect(2, c.w - 2, mid - 1, mid, Ink.Steel);
    for (let x = 3; x < c.w - 2; x += 4) c.set(x, 0, Ink.Iron);
  } else if (face === "top" && k === 1) {
    // Two swept pinstripes frame the roundel and converge on the visor.
    for (let y = 0; y < c.h; y++) {
      const x = Math.floor(c.w * (0.11 + (0.23 * y) / c.h));
      const w = Math.max(1, Math.floor(c.w * 0.085));
      c.rect(x, x + w, y, y + 1, Ink.Ivory);
      c.rect(c.w - x - w, c.w - x, y, y + 1, Ink.Ivory);
    }
  } else if (face === "top") hatch(c, 1, c.w - 1, 0, c.h);
};

function checks(c: TexelCanvas, rows: number, columns: number) {
  for (let y = 0; y < c.h; y++)
    for (let x = 0; x < c.w; x++)
      c.set(x, y, (Math.floor((x * columns) / c.w) + Math.floor((y * rows) / c.h)) % 2 ? Ink.Shadow : Ink.Ivory);
}

// A four-sided jet fits into the chamfered rectangular rear of each nacelle.
function squareJet(p: Part, at: V, w: number, h: number, near: boolean) {
  const [x, y, z] = at;
  const octagon = [
    [-0.66, 1],
    [0.66, 1],
    [1, 0.56],
    [1, -0.56],
    [0.66, -1],
    [-0.66, -1],
    [-1, -0.56],
    [-1, 0.56],
  ];
  const ring = (scale: number, depth: number): V[] =>
    octagon.map(([u, v]) => [x + u * w * scale, y + v * h * scale, z + depth]);
  const rings = [ring(1, 0.18), ring(1, 0), ring(0.83, 0), ring(0.72, 0.043)];
  if (!near && (p.look.number || p.look.glow)) rings.splice(2, 1);
  p.shell(rings, (band) => [trim, "#b4c2c9", "#414c59"][band], false);
  if (p.look.glow) { p.hotLens(rings.at(-1)!); return; }
  const core = p.buffer("glow");
  for (let i = 0; i < octagon.length; i++) {
    core.pos.push(x, y, z + 0.032, ...rings.at(-1)![i], ...rings.at(-1)![(i + 1) % octagon.length]);
    core.col.push(1, 1, 1, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55);
  }
  if (near) {
    // A ceramic bar across the flame gives even the smallest pair a hot centre.
    const pin = ring(0.28, 0.019);
    const ceramic = p.buffer("lit");
    for (let i = 0; i < pin.length; i++) {
      ceramic.pos.push(x, y, z + 0.008, ...pin[i], ...pin[(i + 1) % pin.length]);
      ceramic.col.push(4, 4, 4, 2.2, 2, 1.8, 2.2, 2, 1.8);
    }
  }
}

export function arrowWedge(a: Assembly, p: Part, s: number, style: Style) {
  const side = s > 0 ? "L" : "R";
  if (s === 1 && (style.number || style.glow)) {
    // An arrowhead in the space between the square jets, with swept brake lamps and cooling slots.
    p.hull([[-1.73, 0, 0.51, 0.495, 0.887], [-1.42, 0, 0.46, 0.5, 0.94]], "paint", false, trim);
    rearNumber(p, [0, 0.699, -1.733], 0.334, 0.337, 0, "#26323d", "#fff1d0");
    for (const side of [-1, 1]) {
      tailLamp(p, [side * 0.303, 0.745, -1.736], 0.224, 0.104, side * 0.096, 0);
      for (const y of style.near ? [0.565, 0.618] : [0.59])
        rearFace(p, [side * 0.306, y, -1.734], 0.177, 0.026, "#99a8b0", 0, side * 0.027);
    }
  }
  for (const forward of [false, true]) {
    const x = s * (forward ? 1.14 : 0.91),
      y = forward ? 1.045 : 0.75;
    const z = forward ? -0.64 : -2.02;
    const w = forward ? 0.29 : 0.345,
      h = forward ? 0.184 : 0.236;
    const end = forward ? 1.29 : -0.23;
    const sections: Section[] = [
      [z + 0.14, x, w, y - h, y + h],
      [z + 0.4, x, w * 1.04, y - h, y + h + 0.022],
      [end - 0.33, x, w * 1.04, y - h, y + h * 0.85],
      [end, x - s * 0.08, w * 0.69, y - h + 0.02, y + 0.03],
    ];
    const podBrush: Brush = (c, face, k) => {
      if (k === 0 && face !== "back" && face !== "shoulder") {
        checks(c, face === "top" ? 2 : 3, face === "top" ? 4 : 2);
      } else if (k === 1 && face === "top" && style.near) {
        hatch(c, 1, c.w - 1, 2, c.h - 2);
        for (let j = 4; j < c.h - 4; j += 4) c.rect(2, c.w - 2, j, j + 1, Ink.Iron);
      } else if (face === "left" || face === "right") {
        if (k !== 1) return;
        // A broad double arrow on both exposed flanks points towards the visor.
        for (let j = 1; j < c.h; j++) {
          const sweep = Math.floor(c.h / 2 - Math.abs(j - c.h / 2));
          for (const t of [0.52, 0.7]) {
            const i = Math.floor(c.w * t) + sweep;
            c.rect(i, i + Math.max(1, Math.round(c.w * 0.11)), j, j + 1, Ink.Ivory);
          }
        }
      } else if (face === "front") c.rect(1, c.w - 1, 1, c.h - 1, Ink.Iron);
    };
    if (style.near) bodywork(p, sections, style, [1], podBrush);
    else {
      // The simplified inlet keeps the raised crown of the omitted second ring.
      sections[0][4] = sections[1][4];
      casting(p, [sections[0], sections[2], sections[3]], style);
    }
    squareJet(p, [x, y, z], w, h, style.near);
    // The triangular web meets the hull and the underside of the engine.
    const section = (u: number, top: number, aft: number, fore: number): V[] => [
      [s * u, top - 0.14, aft],
      [s * u, top - 0.14, fore],
      [s * u, top, fore],
      [s * u, top, aft],
    ];
    const inner = section(forward ? 0.47 : 0.29, forward ? 0.75 : 0.69, z + 0.34, end - 0.25);
    const outer = section(Math.abs(x), y + 0.012, z + 0.48, end - 0.38);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const face = [inner[j], inner[i], outer[i], outer[j]];
      if (s < 0) face.reverse();
      if (i !== 2) p.face(face, trim);
      else
        panel(p, face, [0, 2], "top", 1, style, (c) => {
          if (!style.near) return;
          hatch(c, 1, c.w - 1, 1, c.h - 1);
          for (const v of [2, c.h - 3]) c.rect(2, c.w - 2, v, v + 1, Ink.Steel);
        });
    }
    if (!forward) {
      p.hull(
        [
          [z + 0.18, x, 0.26, 0.4, 0.57],
          [end - 0.18, x, 0.245, 0.4, 0.57],
        ],
        "glow",
        false,
      );
      a.socket("exhaust" + side, [x, y, z], p);
      a.socket("spark" + side, [x, 0.4, -1.7], p);
    } else {
      a.socket(s > 0 ? "numberLeft" : "numberRight", [x + s * w * 1.04, y - 0.015, -0.02], p).rotation.y = (s * Math.PI) / 2;
      // The foredeck carries the hinge. At full brake the chequered underside faces the chase camera.
      const hinge: V = [s * 0.9, 0.812, 1.45];
      p.hull(
        [
          [1.34, hinge[0], 0.23, 0.66, 0.819],
          [1.47, hinge[0], 0.22, 0.65, 0.811],
        ],
        trim,
        false,
      );
      const blade = a.part("canard" + side, hinge, p);
      const end = (z: number, x: number, w: number, y: number): V[] => [
        [x - w, y - 0.054, z],
        [x + w, y - 0.054, z],
        [x + w, y, z],
        [x - w, y, z],
      ];
      const aft = end(-0.61, s * 0.044, 0.305, 0.069),
        fore = end(0, 0, 0.32, 0.018);
      blade.face([...aft].reverse(), "#a7b4b8");
      blade.face(fore, trim);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4,
          points = [aft[i], aft[j], fore[j], fore[i]];
        if (i === 1 || i === 3) blade.face(points, "paint");
        else panel(blade, points, [0, 2], "plate", 0, style, (c) => checks(c, style.near ? 3 : 2, style.near ? 4 : 3));
      }
    }
  }
}
