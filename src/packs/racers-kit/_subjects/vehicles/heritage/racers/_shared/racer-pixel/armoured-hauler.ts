import { type Assembly, type Part, type Section, type V, trim } from "../modeling";
import { bodywork, casting, hatch, Ink, panel, type Brush, type Style } from "./panels";
import type { TexelCanvas } from "../../../vehicles/_shared/pixel/canvas";
import { rearFace, rearNumber, tailLamp } from "./rear";

export const haulerNose: Section[] = [
  [0.56, 0, 0.83, 0.54, 1.09],
  [0.88, 0, 0.96, 0.54, 1.05],
  [1.7, 0, 0.73, 0.6, 0.94],
];

function armour(c: TexelCanvas) {
  if (c.w < 5 || c.h < 5) return;
  hatch(c, 1, c.w - 1, 0, c.h);
  for (const x of [2, c.w - 3]) for (const y of [1, c.h - 2]) c.set(x, y, Ink.Chrome);
}

// Mirrored cat's eyes sit deep beneath the brow. The projecting plough forms their lower jaw.
export const haulerDeck: Brush = (c, face, k) => {
  if (face === "top") {
    armour(c);
    if (k !== 1) return;
    for (const x of [Math.floor(c.w * 0.23), Math.floor(c.w * 0.72)])
      for (let j = 3; j < c.h - 2; j += 3) c.rect(x, x + Math.max(1, Math.floor(c.w * 0.08)), j, j + 1, Ink.Shadow);
  }
  if (face !== "front") return;
  c.rect(0, c.w, 0, c.h, Ink.Shadow);
  if (c.h < 5) {
    const y=Math.max(0,c.h-2);
    for (const t of [0.14,0.72]) {
      const x=Math.floor(c.w*t);
      c.rect(x,x+Math.max(1,Math.floor(c.w*0.16)),y,y+1,Ink.Hot,2.45);
    }
    return;
  }
  const y = Math.floor(c.h * 0.51);
  for (const t of [0.13, 0.7]) {
    const x = Math.floor(c.w * t),
      end = x + Math.max(2, Math.round(c.w * 0.16));
    c.rect(x - 1, end + 1, y - 1, c.h - 2, Ink.Iron);
    c.rect(x, end, y, c.h - 2, Ink.Gold);
    c.rect(x + 1, end, y + 1, c.h - 2, Ink.Hot, 2.45);
  }
  c.rect(0, c.w, c.h - 1, c.h, Ink.Steel);
};

function chevrons(c: TexelCanvas, low: number, high: number, pitch: number) {
  c.rect(0, c.w, low, high, Ink.Shadow);
  for (let y = low; y < high; y++)
    for (let x = 0; x < c.w; x++) {
      const offset = Math.floor(Math.abs(x + 0.5 - c.w / 2));
      if ((offset + high - y) % pitch < pitch / 2) c.set(x, y, Ink.Gold);
    }
}

function transom(p: Part, style: Style) {
  if (style.number || style.glow) {
    // A bolted inspection hatch between the two shutter banks. Tall running lights frame the number.
    p.hull([[-1.914, 0, 0.342, 0.669, 1.152], [-1.849, 0, 0.384, 0.654, 1.172]], "#55626c", false);
    rearNumber(p, [0, 0.913, -1.918], 0.412, 0.396, 0, "#e8dcc2");
    for (const s of [-1, 1]) {
      for (const y of [0.817, 1.024])
        tailLamp(p, [s * 0.48, y, -1.873], 0.187, 0.142, 0, 0);
      if (style.near) {
        for (const y of [0.729, 1.09]) rearFace(p, [s * 0.254, y, -1.916], 0.042, 0.042, "#ccd5d1");
        rearFace(p, [s * 0.232, 0.622, -1.869], 0.351, 0.021, "#bec4bd");
      }
    }
  }
  // The full-width casting continues above, between and below both jet openings.
  bodywork(
    p,
    [
      [-1.866, 0, 1.42, 0.565, 1.225],
      [-1.48, 0, 1.45, 0.54, 1.23],
      [-0.86, 0, 1.32, 0.58, 1.02],
    ],
    style,
    [0],
    (c, face, k) => {
      if (face === "back") {
        if (style.near) armour(c);
        const mid = Math.floor(c.h * 0.56);
        chevrons(c, mid, c.h - 1, style.near ? 8 : 4);
        c.rect(0, c.w, 0, Math.max(1, Math.round(c.h * 0.13)), Ink.Iron);
        const x = Math.floor(c.w / 2);
        c.rect(x - 1, x + 1, 1, mid, Ink.Steel);
      } else if (face === "top" && style.near) {
        armour(c);
        if (k === 0) {
          for (const t of [0.14, 0.72]) {
            const x = Math.floor(c.w * t);
            c.rect(x, x + Math.floor(c.w * 0.14), 1, c.h - 1, Ink.Iron);
            for (let i = x + 1; i < x + Math.floor(c.w * 0.14); i += 2) c.set(i, 2, Ink.Chrome);
          }
        }
      }
    },
  );
}

function blind(a: Assembly, p: Part, s: number, style: Style) {
  const x = s * 0.965,
    side = s > 0 ? "L" : "R";
  // The liner sits just forward of the socket. Slots through the blinds reveal the flame at idle.
  const width = 0.83;
  p.box([x, 0.92, -1.877], [width + 0.13, 0.53, 0.018], trim);
  p.box([x, 0.924, -1.89], [width, 0.441, 0.01], "glow", true);
  const blind = a.part("shutter" + side, [x, 1.163, -1.901], p);
  for (const u of [-1, 1]) blind.box([u * 0.412, -0.221, -0.024], [0.046, 0.47, 0.05], "#4c5761");
  for (const [i, offset] of [0.065, 0.28, 0.405].entries()) {
    if (!style.near && (style.number || style.glow)) {
      // A folded steel slat stays closed on every side as the shutter rises.
      const end = (x: number): V[] => [
        [x, -offset - 0.042, -0.066], [x, -offset + 0.020, -0.066],
        [x, -offset + 0.066, -0.012], [x, -offset - 0.008, -0.012],
      ];
      blind.shell([end(-0.412), end(0.412)], (_, side) =>
        side === 0 ? "#788792" : side === 1 ? "#ced5d3" : trim);
      continue;
    }
    casting(
      blind,
      [
        [-0.066, 0, 0.412, -offset - 0.042, -offset + 0.02],
        [-0.012, 0, 0.413, -offset - 0.008, -offset + 0.066],
      ],
      style,
      (c, face) => {
        c.rect(0, c.w, 0, c.h, face === "top" ? Ink.Steel : Ink.Iron);
        if (face !== "back") return;
        c.rect(0, c.w, c.h - 1, c.h, Ink.Chrome);
        if (i === 0) {
          const start = s > 0 ? 1 : Math.floor(c.w * 0.73);
          c.rect(start, start + Math.max(1, Math.floor(c.w * 0.19)), 0, c.h, Ink.Gold);
        }
      },
      trim,
    );
  }
  a.socket("exhaust" + side, [x, 0.96, -1.89], p);
}

export function armouredHauler(a: Assembly, p: Part, s: number, style: Style) {
  if (s === 1) transom(p, style);
  const x = s * 0.975;
  const pod: Section[] = [
    [-1.56, x, 0.431, 0.54, 1.09],
    [-0.91, x, 0.47, 0.535, 1.135],
    [0.42, x, 0.47, 0.54, 1.02],
    [1.14, s * 0.96, 0.355, 0.56, 0.87],
  ];
  bodywork(p, pod, style, [0, 2], (c, face, k) => {
    if (face === "front") {
      c.rect(0, c.w, 0, c.h, Ink.Iron);
      for (let j = 1; j < c.h - 1; j += 2) c.rect(1, c.w - 1, j, j + 1, Ink.Shadow);
    } else if (face === "top" || face === "left" || face === "right") {
      if (style.near) armour(c);
      if (face === "top" && k === 1) {
        const lo = Math.floor(c.h * 0.47),
          hi = c.h - 2;
        c.rect(2, c.w - 2, lo, hi, Ink.Shadow);
        for (let j = lo + 1; j < hi; j += 3) c.rect(2, c.w - 2, j, j + 1, Ink.Steel);
      } else if (k === 2 && face !== "top") {
        const mid = Math.floor(c.h * 0.55);
        c.rect(0, c.w, mid, mid + Math.max(1, Math.floor(c.h / 4)), Ink.Gold);
      }
    }
  });
  // The concave blade's two halves lead at the centre. A steel cutting edge runs along the bottom.
  const blade = (u: number): V[] => {
    const z = 1.967 - u * 0.2;
    return [
      [s * u, 0.54, z],
      [s * u, 0.59, z + 0.007],
      [s * u, 0.72, z - 0.102],
      [s * u, 0.795, z - 0.09],
      [s * u, 0.78, z - 0.24],
      [s * u, 0.55, z - 0.24],
    ];
  };
  const centre = blade(0),
    end = blade(0.745);
  for (let i = 0; i < centre.length; i++) {
    const j = (i + 1) % centre.length,
      face = [centre[i], end[i], end[j], centre[j]];
    if (s < 0) face.reverse();
    if (i === 1 && style.near) {
      panel(p, face, [0, 1], "blade", 0, { ...style, density: 30 }, (c) => {
        c.rect(0, c.w, 0, c.h, Ink.Steel, 0.76);
        const seam = s > 0 ? 0 : c.w - 1;
        c.rect(seam, seam + 1, 0, c.h, Ink.Iron);
        for (let x = 2; x < c.w - 1; x += 5) c.set(x, c.h - 1, Ink.Chrome);
      });
    } else p.face(face, ["#c6ced0", "#687480", "#414953", "#9da5a7", trim, trim][i]);
  }
  p.face(s > 0 ? end.reverse() : end, trim);
  p.hull(
    [
      [-1.63, s * 0.965, 0.39, 0.44, 0.58],
      [0.81, s * 0.965, 0.32, 0.44, 0.59],
    ],
    "glow",
    false,
  );
  a.socket("spark" + (s > 0 ? "L" : "R"), [s * 0.965, 0.44, -1.49], p);
  a.socket(s > 0 ? "numberLeft" : "numberRight", [s * 1.446, 0.77, -0.28], p).rotation.y = (s * Math.PI) / 2;
  blind(a, p, s, style);
}
