import { type Assembly, type Section, trim, steel } from "../modeling";
import { rollingChassis } from "./rolling-chassis";
import { kartLayouts } from "../layouts";
import { racerStyle, bodywork, flames, hatch, Ink, seam } from "./panels";
import { headlamp, powerBlock, supercharger } from "./fittings";
import { rearFace, rearNumber, tailLamp } from "./rear";

export function hotRod(a: Assembly, near: boolean, scheme: string, accent: string) {
  const style = racerStyle(a, near, near ? 28 : 9, scheme, accent);
  const p = a.fixed;
  const { track } = kartLayouts.classic;
  p.hull(
    [
      [-0.97, 0, 0.38, 0.085, 0.23],
      ...(near ? [[-0.32, 0, 0.57, 0.083, 0.24] as Section] : []),
      [0.89, 0, 0.38, 0.095, 0.23],
    ],
    trim,
    false,
  );
  rollingChassis(a, "classic", near);
  for (const s of [1, -1]) {
    const x = s * track / 2;
    a.socket(s === 1 ? "numberLeft" : "numberRight", [s * 0.648, 0.374, -0.012]).rotation.y = (s * Math.PI) / 2;
    bodywork(
      p,
      [
        [-0.45, s * 0.458, 0.189, 0.13, 0.596],
        [0.41, s * 0.458, 0.189, 0.13, 0.563],
        [0.52, s * 0.44, 0.132, 0.17, 0.418],
      ],
      style,
      [1],
      (c, face, k) => {
        if ((face === "left" || face === "right") && k === 0) flames(c, true);
        if (face === "back") flames(c, s < 0);
        if (near && k === 1 && face !== "back") {
          if (face === "top") seam(c, 0, c.w, 0, 1);
          else seam(c, 0, 1, 0, c.h);
        }
        if (face === "top" && k === 0) {
          for (let i = 0; i < c.w; i++) {
            const tongue = Math.round(c.h * (0.38 + 0.44 * Math.pow(Math.cos(i * 1.1), 4)));
            c.rect(i, i + 1, c.h - tongue, c.h, Ink.Fire);
            c.rect(i, i + 1, c.h - Math.floor(tongue * 0.58), c.h, Ink.Gold);
          }
          if (near) {
            const line = Math.floor(c.h * 0.28);
            seam(c, 0, c.w, line, line + 1);
            for (let i = 1; i < c.w; i += 3) c.set(i, line + 1, Ink.Iron);
          }
        }
      },
    );
    if (near) {
      p.rod([s * 0.33, 0.177, -0.72], [s * 0.35, 0.177, 0.88], 0.029, steel);
      p.rod([s * 0.18, 0.21, 0.51], [x, 0.2, 0.62], 0.029, steel);
    }
    headlamp(p, s, style);
  }
  bodywork(
    p,
    [
      [0.33, 0, 0.155, 0.2, 0.62],
      [0.59, 0, 0.21, 0.205, 0.595],
      [0.959, 0, 0.235, 0.208, 0.398],
    ],
    { ...style, printDeck: true, badge: ["top", 0] },
    [1],
    (c, face, k) => {
      if (face === "top" && near) {
        c.rect(1, 2, 0, c.h, Ink.Gold);
        if (k === 0) {
          hatch(c, 2, c.w - 1, 1, c.h - 1);
          c.rect(3, 5, 2, 3, Ink.Chrome);
        } else seam(c, 0, c.w, 0, 1);
      } else if (near && k === 1) seam(c, 0, 1, 0, c.h);
    },
  );
  a.socket("numberFront", [0, 0.5035, 0.7745]).rotation.x = -Math.atan2(0.369, 0.197);
  bodywork(
    p,
    [
      [0.838, 0, 0.249, 0.17, 0.421],
      [1.012, 0, 0.259, 0.162, 0.404],
    ],
    style,
    [0],
    (c, face) => {
      if (face !== "front") return;
      c.rect(0, c.w, 0, c.h, Ink.Shadow);
      c.rect(1, c.w - 1, c.h - 1, c.h, Ink.Chrome);
      for (let i = 2; i < c.w - 1; i += 3) c.rect(i, i + 1, 1, c.h - 1, Ink.Chrome);
    },
  );
  p.box([0, 0.151, 0.981], [0.85, 0.05, 0.088], "#a9b7bd");
  if (near) p.rod([-0.59, 0.2, -0.62], [0.59, 0.2, -0.62], 0.036, steel);
  powerBlock(p, style);
  supercharger(a, style);
  bodywork(
    p,
    [
      [style.number || style.glow ? -1.01 : -1.025, 0, 0.425, 0.14, 0.275],
      [-0.913, 0, 0.435, 0.15, 0.272],
    ],
    style,
    [],
    (c, face) => {
      c.rect(0, c.w, 0, c.h, Ink.Shadow);
      if (face === "top") c.rect(0, c.w, 0, 1, Ink.Steel);
      if (face !== "back") return;
      if (style.number || style.glow) return;
      c.rect(0, c.w, c.h - 1, c.h, Ink.Iron);
      const width = Math.round(c.w * 0.32);
      for (const x of [1, c.w - width - 1]) {
        c.rect(x, x + width, 0, c.h - 1, Ink.Fire);
        c.rect(x + 1, x + width - 1, near ? 1 : 0, c.h - 1, Ink.Glow);
        if (near) c.rect(x + 2, x + width - 2, 1, 2, Ink.Hot, 2.2);
      }
    },
  );
  if (style.number || style.glow) {
    // A porcelain plate replaces the flame badge between the two chrome banks.
    rearNumber(p, [0, 0.368, -0.974], 0.30, 0.232, 0.08);
    for (const s of [-1, 1]) {
      rearFace(p, [s * 0.259, 0.214, -1.021], 0.298, 0.107, "#d2d9d7", 0.07);
      tailLamp(p, [s * 0.259, 0.214, -1.023], 0.265, 0.080, 0, 0.05);
      if (near) {
        for (const rib of [-1, 1])
          rearFace(p, [s * 0.259+rib * 0.080, 0.214, -1.025], 0.011, 0.078, "#913c24", 0);
      }
    }
  }
}
