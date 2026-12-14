import { Color } from "three";
import { type Assembly, type Part, type V, trim, steel } from "../modeling";
import { bodywork, hatch, Ink, panel, seam, type Brush, type Style } from "./panels";
import { rearNumber, tailLamp } from "./rear";

// A two-stroke flash runs forward along the long cockpit sides and nose.
export const needleFlank: Brush = (c, face, section) => {
  if (face !== "left" && face !== "right") return;
  c.rect(0, c.w, 0, Math.max(1, Math.round(c.h * 0.18)), Ink.Shadow);
  seam(c, 0, 1, 0, c.h);
  if (section !== 1) return;
  for (let x = 1; x < c.w - 1; x++) {
    const t = x / c.w;
    const rise = t < 0.52 ? 0.18 + t * 1.22 : 0.18 + (t - 0.52) * 1.22;
    const y = Math.floor(c.h * rise);
    c.rect(x, x + 1, y, y + Math.max(1, Math.round(c.h * 0.25)), Ink.Gold);
  }
  if (c.w > 12) {
    c.set(1, c.h - 2, Ink.Chrome);
    c.set(c.w - 2, c.h - 2, Ink.Chrome);
  }
};

export const needleDeck: Brush = (c, face, section) => {
  if (face === "front") {
    c.rect(0, c.w, 0, c.h, Ink.Iron);
    c.rect(1, c.w - 1, 1, c.h - 1, Ink.Shadow);
  }
  if (face !== "top") return needleFlank(c, face, section);
  // Two diagonals meeting at a sharp return make a lightning flash down the spine.
  for (let j = 0; j < c.h; j++) {
    const t = (j + 0.5) / c.h;
    const step = t < 0.5 ? 0.67 - t * 0.47 : 0.62 - (t - 0.5) * 0.55;
    const x = Math.floor(c.w * step);
    c.rect(x, x + Math.max(1, Math.round(c.w * 0.18)), j, j + 1, Ink.Gold);
  }
  if (section === 0) hatch(c, 1, c.w - 1, 1, c.h - 1);
};

function turbine(p: Part, style: Style) {
  const dressed = style.number || style.glow;
  const n = style.near ? 16 : dressed ? 8 : 10;
  const rim = (i: number, r: number, depth: number): V => {
    const t = i * 2 * Math.PI / n;
    return [0.608 * r * Math.cos(t), 0.812 - 0.431 * r * Math.sin(t), -2.36 + depth];
  };
  const profile: [number, number, string][] = style.near ? [
    [0.48, 0.83, trim], [0.31, 0.99, steel], [0.26, 0.982, trim],
    [0.09, 0.958, steel], [0.056, 1, "#dde8e5"], [0, 1, "glow"],
    [0, 0.933, "#333a46"], [0.042, 0.84, "#6c7985"], [0.055, 0.79, "glow"],
  ] : [[0.38, 0.84, trim], [0.06, 1, steel], [0, 1, "glow"], [0, 0.91, trim], [0.05, 0.78, "glow"]];
  const rings = profile.map(([depth, r]) => Array.from({length: n}, (_, i) => rim(i, r, depth)));
  p.shell(rings, (band) => profile[band][2], false);
  const bowl = p.buffer("glow");
  const edge = new Color(style.glow).toArray();
  for (let i = 0; i < n; i++) {
    bowl.pos.push(...rim(0, 0, 0.055), ...rings.at(-1)![i], ...rings.at(-1)![(i + 1) % n]);
    if (style.glow) bowl.col.push(1, 1, 1, ...edge, ...edge);
    else bowl.col.push(1, 1, 1, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55);
    if (i % 2 !== 0) continue;
    const vane = [rim(i, 0.90, 0.029), rim(i + 0.43, 0.90, 0.029),
      rim(i + 1.35, 0.36, 0.05), rim(i + 1.09, 0.36, 0.05)];
    p.face(vane, "#4a5969");
    if (style.near) p.face([vane[0], vane[3], rim(i + 0.91, 0.40, 0.059)], "#bfccc9");
  }
  // A raised ceramic igniter has a steel bezel and a white conical face inside the hot bowl.
  const bezel = [0.35, 0.30, 0.245].map((r, j) =>
    Array.from({length: n}, (_, i) => rim(i, r, 0.058 - 0.021 * j)));
  p.shell(bezel, band => band === 0 ? "#404953" : "#d3dfe2", false);
  if (dressed) {
    // The horizontal turbine ring carries two amber/seat-colour eyebrows above its rotating vanes.
    for (const side of [-1, 1]) {
      // The bars follow the upper arc inside the foremost lip of the housing.
      tailLamp(p, [side * 0.24, 1.096, -2.359], 0.29, 0.094, -side * 0.101, 0);
    }
    if (style.number) {
      const spinner = Array.from({length: n}, (_, i) => rim(i, 0.38, 0.004));
      p.face(spinner, "#343e4a");
      rearNumber(p, [0, 0.812, -2.358], 0.378, 0.318, 0, null, "#fff2cb");
      return;
    }
  }
  if (style.glow) { p.hotLens(bezel[2]); return; }
  const hot = p.buffer("lit");
  for (let i = 0; i < n; i++) {
    hot.pos.push(...rim(0, 0, 0.002), ...bezel[2][i], ...bezel[2][(i + 1) % n]);
    hot.col.push(5, 5, 5, 2.1, 2.2, 2.3, 2.1, 2.2, 2.3);
  }
}

function sweptFin(a: Assembly, body: Part, s: number, style: Style) {
  const hinge: V = [s * 0.35, 0.92, -1.37];
  const moving = s === 1;
  const blade = moving ? a.part("vane", hinge, body) : body;
  const station = (x: number, y: number, rear: number, front: number, thick: number): V[] =>
    [[x, y, rear], [x, y, front], [x, y + thick, front], [x, y + thick, rear]].map(([x, y, z]) =>
      [s * x + (moving ? 0 : hinge[0]), y + (moving ? 0 : hinge[1]), z + (moving ? 0 : hinge[2])] as V);
  const root = station(-0.068, -0.18, -0.68, 0.45, 0.215);
  // Sweep the narrow tips back beside the nozzle while keeping the cockpit clear.
  const tip = station(0.90, 0.256, -0.97, -0.42, 0.18);
  const skin = (points: V[], face: string, axes: [number, number]) =>
    panel(blade, s < 0 ? points.reverse() : points, axes, face, 0, style, (c) => {
      if (face === "back" || face === "top") {
        c.rect(0, c.w, 0, c.h, Ink.Body);
        c.rect(0, c.w, 0, Math.max(1, Math.round(c.h * 0.30)), Ink.Shadow);
        c.rect(0, c.w, Math.floor(c.h * 0.67), Math.max(1, Math.ceil(c.h * 0.8)), Ink.Gold);
      } else c.rect(0, c.w, 0, c.h, Ink.Iron);
    });
  // Traverse port and starboard skins in opposite winding order.
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const points = [root[j], root[i], tip[i], tip[j]];
    skin(points, ["sole", "front", "top", "back"][i], i % 2 ? [0, 1] : [0, 2]);
  }
  skin([...tip].reverse(), "edge", [2, 1]);
  skin(root, "edge", [2, 1]);
}

export function needleJet(a: Assembly, p: Part, s: number, style: Style) {
  if (s === 1) {
    bodywork(p, [
      [-2.13, 0, 0.455, 0.52, 1.09],
      [-1.78, 0, 0.573, 0.50, 1.134],
      [-1.27, 0, 0.573, 0.495, 1.064],
      [-0.90, 0, 0.333, 0.48, 0.84],
    ], style, [0], (c, face, k) => {
      if (face === "top" && k !== 2) {
        c.rect(1, c.w - 1, 1, c.h - 1, Ink.Shadow);
        for (let j = 2; j < c.h - 1; j += 3) c.rect(2, c.w - 2, j, j + 1, Ink.Steel);
      } else if (face === "left" || face === "right") {
        c.rect(0, c.w, 0, Math.max(1, Math.floor(c.h * 0.2)), Ink.Shadow);
        if (k === 0 || k === 2) {
          for (let i = 1; i < c.w - 1; i += style.near ? 3 : 2) {
            c.rect(i, i + 1, 2, c.h - 2, Ink.Shadow);
            if (style.near) c.rect(i + 1, i + 2, 3, c.h - 2, Ink.Steel);
          }
        }
        if (!style.near) return;
        seam(c, 0, 1, 0, c.h);
        for (let i = 2; i < c.w; i += 5) c.set(i, c.h - 2, Ink.Chrome);
      }
    });
    turbine(p, style);
    // A recessed intake and its swept eyebrows sit above the root of the needle.
    bodywork(p, [
      [1.05, 0, 0.242, 0.531, 0.831],
      [1.49, 0, 0.223, 0.545, 0.756],
    ], {...style, density: style.near ? 42 : 18, badge: ["top", 0]}, [], (c, face) => {
      if (face !== "front") return;
      c.rect(0, c.w, 0, c.h, Ink.Shadow);
      const middle = Math.floor(c.h * 0.48), eye = Math.max(1, Math.floor(c.w * 0.27));
      c.rect(0, c.w, c.h - 1, c.h, Ink.Iron);
      for (const x of [1, c.w - 1 - eye]) {
        c.rect(x, x + eye, middle, c.h - 1, Ink.Gold);
        c.rect(x + 1, x + eye, middle + 1, c.h - 1, Ink.Hot, 2.4);
      }
      c.rect(1, c.w - 1, 0, 1, Ink.Steel);
      for (let x = 2; x < c.w - 2; x += 3) c.rect(x, x + 1, 1, middle - 1, Ink.Iron);
    });
  }
  sweptFin(a, p, s, style);
  const side = s === 1 ? "L" : "R";
  a.socket("exhaust" + side, [0, 0.812, -2.36], p);
  a.socket("spark" + side, [s * 0.32, 0.38, -1.66], p);
  a.socket(s === 1 ? "numberLeft" : "numberRight", [s * 0.575, 0.81, -1.49], p).rotation.y = s * Math.PI / 2;
}
