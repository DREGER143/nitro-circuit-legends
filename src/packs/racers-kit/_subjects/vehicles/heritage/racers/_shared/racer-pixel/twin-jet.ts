import { type Assembly, type Part, type Section, type V, steel, trim } from "../modeling";
import { bodywork, casting, hatch, Ink, legend, seam, type Style } from "./panels";
import { jetNozzle } from "./fittings";
import { TexelCanvas } from "../../../vehicles/_shared/pixel/canvas";
import { rearFace, rearNumber, tailLamp } from "./rear";

// The low cutwater houses the compressor mouth. Its teeth stop short of the floor.
function inlet(c: TexelCanvas) {
  c.rect(0, c.w, 0, c.h, Ink.Shadow);
  c.rect(1, c.w - 1, c.h - 1, c.h, Ink.Body, 0.55);
  c.rect(1, c.w - 1, 1, c.h - 2, Ink.Iron);
  for (let x = 2; x < c.w - 1; x += 2) c.set(x, c.h - 3, Ink.Chrome);
}

// The stepped face above the mouth has two separate lamp wells under one brow.
// On this sloped panel the rear edge (row zero) is the highest point.
function compressorFace(c: TexelCanvas) {
  const eye = Math.max(1, Math.floor(c.w * 0.28));
  c.rect(0, c.w, 0, 1, Ink.Body, 0.52);
  c.rect(0, c.w, 1, c.h - 1, Ink.Shadow);
  for (const x of [1, c.w - eye - 1]) {
    c.rect(x, x + eye, 1, Math.max(2, c.h - 2), Ink.Ivory);
    c.rect(x, x + eye, 2, Math.max(3, c.h - 1), Ink.Hot, 2.4);
  }
  const bridge = Math.floor(c.w / 2);
  c.rect(bridge, bridge + 1, 1, c.h, Ink.Body, 0.62);
  if (eye >= 3) {
    c.set(eye, 1, Ink.Shadow);
    c.set(c.w - eye - 1, 1, Ink.Shadow);
  }
}

export function twinJet(a: Assembly, p: Part, sign: number, style: Style) {
  const x = sign * 1.02,
    side = sign === 1 ? "L" : "R";
  const dressed = style.number || style.glow;
  if (dressed && sign === 1) {
    // The pilot pod ends in its own tapered cowling between the separate jet booms.
    p.hull([[-1.22, 0, 0.45, 0.505, 0.982], [-0.89, 0, 0.41, 0.52, 1.00]], "paint", false, trim);
    rearNumber(p, [0, 0.768, -1.224], 0.331, 0.339, 0);
    for (const side of [-1, 1]) {
      tailLamp(p, [side * 0.277, 0.79, -1.225], 0.165, 0.158, side * 0.042, 0);
      for (const y of style.near ? [0.57, 0.62] : [0.59])
        rearFace(p, [side * 0.275, y, -1.226], 0.19, 0.025, "#95a5af");
    }
  }
  // A slender prow, a raised compressor case and a cut-away tail reveal the turbine bell.
  bodywork(
    p,
    [
      [-1.91, x, 0.355, 0.55, 1.2],
      [-1.49, x, 0.43, 0.51, 1.3],
      [-0.3, x, 0.43, 0.51, 1.27],
      [0.45, x, 0.42, 0.52, 1.24],
      [0.74, x, 0.36, 0.54, 0.976],
      [1.52, x, 0.348, 0.55, 0.933],
      [2.18, x, 0.251, 0.6, 0.857],
    ],
    { ...style, lettering: sign > 0 ? "left" : "right", printFlank: sign > 0 ? "left" : "right",
      badge: sign > 0 ? ["top", 1] : undefined },
    [0, 1, 5],
    (c, face, k) => {
      if (face === "front") return inlet(c);
      if (face === "back") {
        c.rect(0, c.w, 0, c.h, Ink.Iron);
        return;
      }
      const top = face === "top";
      if (k === 1 && style.scheme === "twoTone") {
        for (let i = 0; i < c.part.length; i++) {
          if (c.part[i] === Ink.Body) c.part[i] = Ink.Accent;
        }
      }
      if (style.near && (k === 1 || k === 2 || k === 4 || k === 5)) {
        if (top) seam(c, 0, c.w, 0, 1);
        else seam(c, 0, 1, 0, c.h);
      }
      if (face === "shoulder") return;
      if (top) {
        if (k === 3) return compressorFace(c);
        if (k >= 4) {
          const stripe = sign > 0 ? c.w - 3 : 1;
          c.rect(stripe, stripe + 2, 1, c.h, Ink.Ivory);
        }
        if (style.near && (k === 1 || k === 5)) {
          const y = Math.round(c.h * 0.28);
          hatch(c, 2, c.w - 2, y, c.h - 2);
          c.rect(3, 5, y + 1, y + 2, Ink.Steel);
        }
        if (k === 2 && style.near) {
          c.rect(2, c.w - 2, 1, c.h - 1, Ink.Shadow);
          for (let j = 2; j < c.h - 1; j += 3) c.rect(2, c.w - 2, j, j + 1, Ink.Steel);
        }
        return;
      }
      if (k === 0 && style.near) {
        c.rect(1, c.w - 1, 2, c.h - 1, Ink.Shadow);
        for (let j = 3; j < c.h - 1; j += 3) c.rect(2, c.w - 2, j, j + 1, Ink.Steel);
      }
      if (style.near && k === 2) {
        // Three raked slots have a deep opening and a narrow lip.
        for (let j = 2; j < c.h - 1; j++) {
          const rake = j > c.h / 2 ? 1 : 0;
          for (let i = 1; i < c.w - 3; i += 4) {
            c.rect(i + rake, i + rake + 2, j, j + 1, Ink.Shadow);
            c.set(i + rake + 2, j, Ink.Steel);
          }
        }
      }
      if (k === 5 && style.near) {
        // The nose marker sits just under the chine.
        c.rect(c.w - 5, c.w - 1, c.h - 3, c.h - 1, Ink.Shadow);
        c.rect(c.w - 4, c.w - 2, c.h - 2, c.h - 1, Ink.Gold);
      }
      if (k === 1 && style.near) {
        seam(c, 2, c.w - 2, c.h - 3, c.h - 2);
        for (let i = 2; i < c.w - 2; i += 5) c.set(i, c.h - 2, Ink.Iron);
      }
      if (k === 0) c.rect(0, 1, 1, c.h, Ink.Gold);
      if (k === 4 && style.near && c.h >= 5)
        legend(c, style.words === undefined ? "JET" : face === (sign > 0 ? "left" : "right") ? style.words : "", face === "left" ? c.w - 2 : 1, 1, Ink.Ivory, face === "left");
    },
  );
  for (const z of [-0.61, 0.56])
    p.rod([sign * 0.28, 0.65, z], [sign * 0.86, 0.8, z + 0.16], 0.105, steel, style.near ? 6 : 4);
  // Two separate repulsor shoes leave a gap under each intake.
  for (const [rear, front] of style.near
    ? [
        [-1.87, -0.48],
        [0.27, 1.77],
      ]
    : [[-1.87, 1.77]]) {
    p.hull(
      [
        [rear, x, 0.235, 0.435, 0.58],
        [rear + 0.115, x, 0.324, 0.42, 0.567],
        [front - 0.1, x, 0.303, 0.42, 0.567],
        [front, x, 0.214, 0.456, 0.58],
      ],
      "glow",
      false,
    );
  }
  const outlet: V = [x, 0.84, -2.18];
  jetNozzle(p, outlet, style.near);
  a.socket("exhaust" + side, outlet, p);
  a.socket("spark" + side, [x, 0.42, -1.8], p);
  a.socket("number" + (sign === 1 ? "Left" : "Right"), [sign * 1.45, 0.86, -0.82], p).rotation.y = (sign * Math.PI) / 2;
  // The hinge is at the aft edge. Negative X rotation lifts the broad forward edge.
  const flap = a.part("flap" + side, [x, 1.315, -1.985], p);
  for (const s of [-1, 1]) {
    if (style.near) p.rod([x + s * 0.23, 1.065, -1.86], [x + s * 0.23, 1.312, -1.985], 0.042, steel, dressed ? 4 : 6);
  }
  if (style.near) p.rod([x - 0.3, 1.301, -1.985], [x + 0.3, 1.301, -1.985], 0.028, "#84929f", 8);
  casting(
    flap,
    [
      [-0.174, 0, 0.353, -0.019, 0.090],
      ...(style.near ? [[0.16, 0, 0.387, -0.007, 0.043] as Section] : []),
      [0.589, 0, 0.365, -0.012, 0.025],
    ],
    style,
    (c, face, k) => {
      if (face === "top" || face === "back") {
        c.rect(0, c.w, 0, c.h, Ink.Shadow);
        for (let j = 0; j < c.h; j++) {
          const shift = Math.floor((j + (k ? 6 : 0)) / 2);
          for (let i = 1; i < c.w - 1; i++) if ((i + shift) % 6 < 3) c.set(i, j, Ink.Gold);
        }
      }
    },
  );
  if (dressed && !style.near) {
    flap.hull([[-0.176, sign * 0.335, 0.033, -0.016, 0.08], [0.535, sign * 0.342, 0.027, -0.016, 0.018]], "#d3cdbb", false);
    return;
  }
  // Swept outer fences grow from the brake casting and lift with it.
  casting(
    flap,
    [
      [-0.176, sign * 0.335, 0.033, -0.016, 0.08],
      ...(style.near ? [[0.12, sign * 0.36, 0.033, -0.02, 0.073] as Section] : []),
      [0.535, sign * 0.342, 0.027, -0.016, 0.018],
    ],
    style,
    (c, face) => {
      if (face === "left" || face === "right") c.rect(0, c.w, c.h - 2, c.h - 1, Ink.Ivory);
    },
  );
}
