import { type Assembly, type Part, type V, trim, steel, rubber } from "../modeling";
import { racerStyle, bodywork, Ink, seam, type Style } from "./panels";
import { rollingChassis } from "./rolling-chassis";
import { rearFace, rearNumber, tailLamp } from "./rear";

// A continuous square section through each bend leaves a solid welded roof rail.
function roofRail(p: Part, s: number) {
  const path = [[0.40, -0.83], [1.52, -0.41], [1.52, 0.01], [0.54, 0.45]];
  const rings = path.map(([y, z], i): V[] => {
    const prev = path[Math.max(0, i - 1)], next = path[Math.min(path.length - 1, i + 1)];
    const dy = next[0] - prev[0], dz = next[1] - prev[1];
    const r = 0.055 / Math.hypot(dy, dz);
    return [[-1,-1], [1,-1], [1,1], [-1,1]].map(([u, v]) =>
      [s * 0.49 + u * 0.054, y + v * dz * r, z - v * dy * r]);
  });
  p.shell(rings, (_, side) => side === 2 ? "#59616a" : trim);
}

function lightBar(p: Part, near: boolean) {
  p.box([0, 1.521, -0.40], [1.10, 0.095, 0.116], trim);
  for (const x of [-0.372, -0.124, 0.124, 0.372]) {
    // Amber pilot lenses face the field behind; the larger driving lenses face forward.
    if (near) {
      p.turn([x, 1.609, -0.485], [0, 0, 1], [
        [0, 0.048, "glow"], [0.001, 0.071, "#b28351"], [0.005, 0.102, trim],
        [0.037, 0.108, "#555e64"], [0.119, 0.108, trim], [0.127, 0.084, "glow"],
        [0.132, 0.061, "#fff8d7"],
      ], 10, true, "start");
    } else {
      p.turn([x, 1.609, -0.48], [0, 0, 1],
        [[0, 0.076, "glow"], [0.005, 0.1185, trim], [0.12, 0.1185, "glow"]], 6, true, "start");
    }
  }
}

function spareCarrier(a: Assembly, near: boolean) {
  const spare = a.part("antenna", [0, 0.42, -0.861]);
  if (near) spare.box([0, 0.073, -0.027], [0.196, 0.238, 0.126], steel);
  spare.turn([0, 0.132, -0.044], [0, 0, -1], near ? [
    [0, 0.218, rubber], [0.031, 0.263, "#393f44"], [0.115, 0.263, rubber],
    [0.15, 0.218, "#393f44"], [0.152, 0.146, "#dcc791"], [0.142, 0.111, trim],
    [0.155, 0.057, "#b6aaa0"],
  ] : a.look.number ? [[0, 0.255, rubber], [0.15, 0.255, "#393f44"]] : [[0, 0.255, rubber], [0.144, 0.255, trim], [0.151, 0.137, "#c6ad79"]], near ? 16 : 8);
  if (a.look.number) {
    // The canvas spare cover and the bib sway as one with the carrier.
    const sides = near ? 16 : 8;
    const cover = Array.from({ length: sides }, (_, i): V => {
      const angle = 2 * Math.PI * i / sides;
      return [0.187 * Math.cos(angle), 0.132 - 0.187 * Math.sin(angle), -0.204];
    });
    spare.face(cover, "#ddc393");
    rearNumber(spare, [0, 0.132, -0.204], 0.28, 0.288, 0, null);
    if (near) for (const s of [-1, 1])
      rearFace(spare, [s * 0.157, 0.132, -0.205], 0.024, 0.083, "#b19a72");
  } else if (near) {
    spare.box([0, 0.132, -0.205], [0.136, 0.039, 0.018], "#dfc599");
    for (let i = 0; i < 5; i++) {
      const t = i * 2 * Math.PI / 5;
      spare.box([0.087 * Math.cos(t), 0.132 + 0.087 * Math.sin(t), -0.198],
        [0.031, 0.031, 0.012], steel);
    }
  }
}

export function duneBuggy(a: Assembly, near: boolean, scheme: string, accent: string) {
  const style = racerStyle(a, near, near ? 24 : 6, scheme, accent);
  const p = a.fixed;
  rollingChassis(a, "buggy", near);
  p.hull([[-1.075, 0, 0.49, 0.24, 0.414], [-0.35, 0, 0.53, 0.18, 0.38],
    [1.045, 0, 0.358, 0.217, 0.355]], trim, false);
  for (const s of [-1, 1]) {
    const suffix = s > 0 ? "L" : "R";
    bodywork(p, [
      [-0.85, s * 0.432, 0.113, 0.334, 0.459],
      [-0.405, s * 0.453, 0.18, 0.222, 0.703],
      [0.328, s * 0.453, 0.18, 0.222, 0.666],
      [0.506, s * 0.403, 0.139, 0.278, 0.541],
    ], { ...style, printFlank: s > 0 ? "left" : "right" }, [0], (c, face, k) => {
      if (face === "top" || face === "shoulder") {
        c.rect(0, c.w, 0, Math.max(1, Math.round(c.h * 0.46)), Ink.Sand);
      }
      if (face !== "left" && face !== "right") return;
      const horizon = Math.ceil(c.h * 0.42);
      c.rect(0, c.w, 1, horizon, Ink.Sand);
      if (k === 1 && near) {
        // Dune ridge and a low sun on the forward half, clear of the side board.
        for (let x = 0; x < c.w; x++) {
          const ridge = Math.round(c.h * 0.22 * (1 - Math.abs(x / c.w - 0.73) * 3));
          c.rect(x, x + 1, horizon, horizon + Math.max(0, ridge), Ink.Sand);
        }
        const x = Math.floor(c.w * 0.72), y = c.h - 3;
        c.rect(x - 1, x + 2, y - 1, y + 2, Ink.Gold);
        c.rect(x - 2, x + 3, y, y + 1, Ink.Gold);
        seam(c, 0, 1, 0, c.h);
      }
    });
    roofRail(p, s);
    if (near) {
      // Recovery eyes on the bumper and amber markers on the mud flaps.
      p.box([s * 0.364, 0.33, -1.073], [0.143, 0.079, 0.006], steel);
      p.box([s * 0.364, 0.33, -1.077], [0.089, 0.035, 0.009], trim);
      if (!style.number && !style.glow) p.box([s * 0.61, 0.349, -0.947], [0.102, 0.032, 0.012], "glow");
    }
    if (near) {
      p.box([s * 0.493, 0.481, -0.796], [0.141, 0.115, 0.142], "#a89b7c");
      p.rod([s * 0.49, 0.40, -0.8], [s * 0.29, 0.43, -0.93], 0.049, steel, 4);
    }
    // Split rubber skirts hang aft of the two knobbly rear wheels.
    p.box([s * 0.61, 0.283, -0.922], [0.358, 0.279, 0.045], rubber);
    if (near) p.box([s * 0.61, 0.387, -0.946], [0.324, 0.036, 0.01], "#b79e72");
    if (style.number || style.glow) {
      // Two wide lenses share a mud-flap guard. The slotted skid plate sits below the spare.
      rearFace(p, [s * 0.526, 0.331, -0.954], 0.235, 0.161, "#675c48");
      for (const y of [0.299, 0.363])
        tailLamp(p, [s * 0.526, y, -0.960], 0.206, 0.048, 0, 0);
      if (near) for (const y of [0.272, 0.305])
        rearFace(p, [s * 0.159, y, -1.076], 0.214, 0.014, "#acb4b5");
    }
    a.socket("exhaust" + suffix, [s * 0.17, 0.467, -0.99]);
    if (near || !(style.number || style.glow)) p.turn([s * 0.17, 0.467, -0.99], [0, 0, 1],
      [[0, 0.049, trim], [0.015, 0.064, steel], [0.18, 0.059, trim]], near ? 8 : 4);
    a.socket(s > 0 ? "numberLeft" : "numberRight", [s * 0.635, 0.426, -0.17]).rotation.y = s * Math.PI / 2;
  }
  lightBar(p, near);
  spareCarrier(a, near);
  bodywork(p, [
    [0.29, 0, 0.236, 0.304, 0.773], [0.61, 0, 0.284, 0.271, 0.728],
    [1.075, 0, 0.345, 0.222, 0.477],
  ], { ...style, printDeck: true, badge: ["top", 1] }, [0], (c, face) => {
    if (face === "top") {
      c.rect(0, Math.max(1, Math.round(c.w * 0.22)), 0, c.h, Ink.Sand);
      c.rect(Math.floor(c.w * 0.78), c.w, 0, c.h, Ink.Sand);
    }
    if (face !== "front") return;
    c.rect(0, c.w, 0, c.h, Ink.Iron);
    c.rect(1, c.w - 1, 1, c.h - 1, Ink.Steel);
    if (near) {
      for (const x of [2, c.w - 3]) c.set(x, c.h - 2, Ink.Shadow);
      for (let x = 4; x < c.w - 3; x += 3) c.rect(x, x + 1, 1, c.h - 2, Ink.Iron);
    }
  });
  a.socket("numberFront", [0, 0.6095, 0.8425]).rotation.x = -Math.atan2(0.465, 0.251);
}
