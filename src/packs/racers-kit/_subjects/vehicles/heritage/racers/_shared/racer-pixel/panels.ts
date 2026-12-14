// Each casting has a flat flank, a cut shoulder and a crown. Paint is cut into the skin.
import { Color, Vector3 } from "three";
import { bakeFace } from "../../../vehicles/_shared/pixel/baker";
import { TexelCanvas } from "../../../vehicles/_shared/pixel/canvas";
import type { RacerLook } from "./look";
import { eachTextTexel, textWidth } from "../../../vehicles/_shared/pixel/livery-font";
import { peaks, patternBits, PATTERNS, FLAME_CORE_BIT } from "../../../vehicles/_shared/pixel/livery-pattern";
import { wheelFaces } from "../../../vehicles/_shared/pixel/wheel";
import { type Assembly, type Part, type V, type Section, trim } from "../modeling";

export enum Ink {
  Body,
  Accent,
  Shadow,
  Iron,
  Steel,
  Chrome,
  Ivory,
  Fire,
  Gold,
  Glow,
  Glass,
  Hot,
  Sand,
  GlowCore,
  GlowLip,
}
const fixed = ["", "", "#20232b", "#404954", "#84919d", "#d0d9d8", "#fff1d5", "#f45a21", "#ffbc42", "", "#274251", "#fffcf0", "#dcba82"];
export type Style = RacerLook & {
  density: number; near: boolean; scheme: string; accent: string;
  printDeck?: boolean;
  badge?: [face: string, section: number];
  lettering?: string;
  printFlank?: string;
};
export function racerStyle(a: Assembly, near: boolean, density: number, scheme: string, accent: string): Style {
  return { ...a.look, near, density, scheme: a.look.pattern ? "solid" : scheme,
    accent: a.look.secondary ?? (accent === "dark" ? "#26292e" : "#f2efe6") };
}

export type Brush = (c: TexelCanvas, side: string, section: number) => void;

export function legend(c: TexelCanvas, word: string, x: number, y: number, ink: Ink, reverse = false) {
  eachTextTexel(word, (i, j) => c.set(reverse ? x - i : x + i, y + j, ink));
}

export function flames(c: TexelCanvas, reversed: boolean) {
  for (let j = 0; j < c.h - 1; j++)
    for (let i = 0; i < c.w; i++) {
      const f = (reversed ? c.w - i - 0.5 : i + 0.5) / c.w;
      const mask = patternBits({
        key: "left",
        f: f * 2,
        y: (j + 0.5) / c.h,
        low: 0,
        high: 1,
        x: 0,
        length: 2,
        width: 1,
        start: 0,
        span: 2,
      });
      if (mask & 4) c.set(i, j, mask & FLAME_CORE_BIT ? Ink.Gold : Ink.Fire);
    }
}

// Map a deck to the core mask's stencil. Side-only motifs run lengthwise down the bonnet.
const masks: Record<string, number> = { twinStripes: 1, rally: 2, flames: 3, chequer: 4, split: 5, dots: 6, bolt: 7 };
function printed(pattern: string, u: number, v: number, near: boolean) {
  if (pattern === "peaks") return peaks(v, u);
  if (pattern === "band") return v > 0.36 && v < 0.68;
  const pitch = !near && pattern === "chequer" ? 0.49 : 1;
  const mask = PATTERNS[masks[pattern]];
  const deck = pattern === "twinStripes" || pattern === "dots" || pattern === "chequer";
  return mask?.({ key: deck ? "top" : "left", x: pattern === "twinStripes" ? Math.round((u - 0.5) * 9) / 9 : (u - 0.5) * pitch, y: u * 0.7, f: v * pitch * (deck ? 0.5 : 1.3),
    low: 0, high: 0.7, length: 1.3, width: 1, start: 0, span: 1.3 });
}

function raceDigits(c: TexelCanvas, value: string, face: string) {
  const width = textWidth(value);
  const scale = Math.max(1, Math.floor(Math.min(c.w / (width + 3), c.h / 8)));
  const x0 = Math.floor((c.w - width * scale) / 2), y0 = Math.floor((c.h - 5 * scale) / 2);
  // A stepped ivory roundel keeps the digits legible over any paint or pattern.
  c.rect(x0-scale, x0+(width+1)*scale, y0, y0+5*scale, Ink.Ivory);
  c.rect(x0, x0+width*scale, y0-scale, y0+6*scale, Ink.Ivory);
  eachTextTexel(value, (x, y) => {
    const i = x0 + (face === "left" ? width-1-x : x) * scale;
    const j = y0 + (face === "top" ? 4-y : y) * scale;
    c.rect(i, i+scale, j, j+scale, Ink.Shadow);
  }, face === "top");
}

function printSurface(style: Style, face: string, section: number) {
  return (style.printDeck && face === "top" && (style.near || section === 1))
    || (style.near && face === style.printFlank && section === 1);
}

function baseCoat(c: TexelCanvas, style: Style, surface: string, section: number) {
  for (let j = 0; j < c.h; j++)
    for (let i = 0; i < c.w; i++) {
      const u = (i + 0.5) / c.w,
        v = (j + 0.5) / c.h;
      const stripe = surface === "top" && Math.abs(u - 0.5) < 0.16;
      const accent =
        (style.pattern && printSurface(style, surface, section) && printed(style.pattern,
          surface === "top" ? u : v, surface === "top" ? v : u, style.near)) ||
        (style.scheme === "stripe" && stripe) ||
        (style.scheme === "twoTone" && section === 0) ||
        (style.scheme === "band" && surface !== "top" && v > 0.24 && v < 0.58);
      c.set(i, j, accent ? Ink.Accent : Ink.Body, accent ? 1 : style.near && j === c.h - 1 ? 1.08 : 0.9);
    }
}

// Shade the current enamel so a shut line also crosses a body-colour stripe.
export function seam(c: TexelCanvas, x0: number, x1: number, y0: number, y1: number) {
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++)
      if (c.at(x, y) === Ink.Body || c.at(x, y) === Ink.Accent) c.shadeAt(x, y, 0.52);
}

export function hatch(c: TexelCanvas, x0: number, x1: number, y0: number, y1: number) {
  seam(c, x0, x1, y0, y0 + 1);
  seam(c, x0, x1, y1 - 1, y1);
  seam(c, x0, x0 + 1, y0, y1);
  seam(c, x1 - 1, x1, y0, y1);
}

// UVs use a planar projection. Only the clipped polygon emits triangles.
export function panel(
  p: Part,
  points: V[],
  axes: [number, number],
  side: string,
  section: number,
  style: Style,
  brush?: Brush,
) {
  const [u, v] = axes;
  const range = (axis: number) => {
    const a = points.map((pt) => pt[axis]);
    return [Math.min(...a), Math.max(...a)];
  };
  const [u0, u1] = range(u),
    [v0, v1] = range(v);
  const badge = style.number && style.badge?.[0] === side && style.badge[1] === section;
  const words = style.near && side === style.lettering && section === 4 ? style.words : undefined;
  const print = printSurface(style, side, section) && style.pattern && style.pattern !== "none";
  const w = Math.max(1, badge ? textWidth(style.number!) + 3 : 0, words ? textWidth(words)+2 : 0,
    print ? 9 : 0, Math.round((u1 - u0) * style.density));
  const h = Math.max(badge ? 8 : 1, print ? 5 : 1, Math.round((v1 - v0) * style.density));
  const c = new TexelCanvas(w, h);
  baseCoat(c, style, side, section);
  brush?.(c, side, section);
  if (badge) raceDigits(c, style.number!, side);
  if (style.glow) {
    // Group the lamp texels by row so both separated lenses have their own hot centre.
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (c.at(x, y) !== Ink.Glow) continue;
      let end = x + 1;
      while (end < w && c.at(end, y) === Ink.Glow) end++;
      if (end - x >= 3 && y >= Math.floor(h / 3) && y <= Math.ceil(2 * h / 3)) {
        const middle = Math.floor((x + end - 1) / 2);
        c.set(middle, y, Ink.GlowCore);
        if (middle + 1 < end - 1) c.set(middle + 1, y, Ink.GlowLip);
      }
      x = end - 1;
    }
  }
  const keys = Uint16Array.from(c.part, (ink, i) => ink * 256 + Math.round(c.shade[i] * 100));
  const uv: [number, number][] = points.map((pt) => [
    ((pt[u] - u0) / (u1 - u0)) * (w - 1e-7),
    ((pt[v] - v0) / (v1 - v0)) * (h - 1e-7),
  ]);
  const origin = new Vector3(...points[0]);
  const normal = new Vector3(...points[1])
    .sub(origin)
    .cross(new Vector3(...points[2]).sub(origin))
    .normalize();
  bakeFace(points, uv, normal.toArray() as V, { width: w, height: h, keys }, (key) => {
    const ink = key >> 8,
      shade = (key % 256) / 100;
    const luminous = ink === Ink.Glow || ink === Ink.GlowCore || ink === Ink.GlowLip;
    const role = ink === Ink.Body ? "paint" : luminous ? "glow" : "lit";
    const { pos, col } = p.buffer(role);
    const color = new Color(ink === Ink.Accent ? style.accent : ink === Ink.Glow ? style.glow ?? "#ffffff" : fixed[ink] || "#ffffff").multiplyScalar(shade);
    if (ink === Ink.GlowLip) color.set(style.glow!).lerp(new Color("white"), 0.30);
    return { buffer: { positions: pos, colors: col, normals: [] }, color: color.toArray() as V };
  });
}

export function casting(p: Part, stations: Section[], style: Style, brush?: Brush, shoulder = "paint", panelShoulders = false) {
  const rings = stations.map(([z, x, w, b, t]): V[] => [
    [x - w, b, z],
    [x + w, b, z],
    [x + w, t - (t - b) * 0.22, z],
    [x + w * 0.74, t, z],
    [x - w * 0.74, t, z],
    [x - w, t - (t - b) * 0.22, z],
  ]);
  const surfaces = ["floor", "left", "shoulder", "top", "shoulder", "right"];
  for (let k = 1; k < rings.length; k++) {
    const a = rings[k - 1],
      b = rings[k];
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length,
        face = [a[i], a[j], b[j], b[i]];
      if (i === 0) p.face(face, trim);
      else if (!panelShoulders && (i === 2 || i === 4)) p.face(face, shoulder);
      else panel(p, face, i === 3 ? [0, 2] : [2, 1], surfaces[i], k - 1, style, brush);
    }
  }
  panel(p, [...rings[0]].reverse(), [0, 1], "back", 0, style, brush);
  panel(p, rings[rings.length - 1], [0, 1], "front", rings.length - 1, style, brush);
}

// Dress a pressed body shell before stamping its hardware and markings.
export function bodywork(p: Part, stations: Section[], style: Style, dark: readonly number[], brush: Brush) {
  casting(p, stations, style, (c, face, section) => {
    const flank = face === "left" || face === "right";
    const darkPaint = dark.includes(Math.min(section, stations.length - 2));
    for (let y = 0; y < c.h; y++) {
      for (let x = 0; x < c.w; x++) {
        const accent = c.at(x, y) === Ink.Accent;
        let shade = accent ? 1 : darkPaint ? 0.62 : 0.9;
        if (style.near && face !== "shoulder") {
          if (y === c.h - 1) shade = darkPaint && !accent ? 0.82 : 1.08;
          else if (flank && y === 1) shade = darkPaint && !accent ? 0.48 : 0.7;
        }
        c.shadeAt(x, y, shade);
      }
    }
    brush(c, face, section);
    if (flank && c.h > 1) c.rect(0, c.w, 0, 1, Ink.Shadow);
  }, "paint", true);
}

// Reserve far triangles for legible markings and lamps. The tyre keeps its contact and full tread.
export function coarseFinish(p: Part) {
  return p.far && (p.look.number || p.look.glow || (p.look.pattern && p.look.pattern !== "none"));
}

export function roadWheel(p: Part, radius: number, width: number, side: number, near: boolean) {
  const style = p.look.wheels ?? "star";
  const oddFacets = ["star", "dish", "steel", "cover", "chrome", "turbine"].includes(style);
  const faceWidth = near && style === "utility" ? width * 0.508 / 0.56 : width;
  wheelFaces(radius, faceWidth, side, (points, inside, color) => {
    // A 15-facet wheel has a top chord. Keep the stock rolling radius on both sides.
    if (near && oddFacets) for (const point of points) if (point[1] > 0) point[1] /= Math.cos(Math.PI / 15);
    const a = new Vector3(...points[0]);
    const normal = new Vector3(...points[1]).sub(a).cross(new Vector3(...points[2]).sub(a));
    if (normal.dot(a.clone().sub(new Vector3(...inside))) < 0) points.reverse();
    p.face(points, color);
  }, p.look.rims, coarseFinish(p) ? 8 : 10, style, near ? "near" : "mid");
}
