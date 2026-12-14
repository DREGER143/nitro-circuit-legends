import { type Assembly, type Part, type V, steel, trim } from "../modeling";
import { rollingChassis } from "./rolling-chassis";
import { racerStyle, bodywork, casting, Ink, panel, seam, type Style } from "./panels";
import { rearFace, rearNumber, tailLamp } from "./rear";

// Thin upswept tips and a deep notch separate the two lobes in the player's projection.
function sharkFluke(flap: Part, side: number, style: Style) {
  const stations = [
    // Span, trailing edge, leading edge, lower and upper skin.
    [0.025, -0.18, 0.052, -0.065, 0.018],
    [0.25, -0.21, 0.024, -0.093, -0.022],
    [0.48, -0.36, -0.052, -0.037, 0.059],
    [0.63, -0.435, -0.16, 0.074, 0.135],
    [0.732, -0.41, -0.34, 0.219, 0.239],
  ];
  if (!style.near) stations.splice(3, 1);
  const skins = stations.map(([x, rear, front, low, high]): V[] => [
    [side * x, low, rear], [side * x, low + 0.014, front],
    [side * x, high, front], [side * x, high, rear + 0.013],
  ]);
  for (let k = 1; k < skins.length; k++) {
    for (let edge = 0; edge < 4; edge++) {
      const next = (edge + 1) % 4;
      const face = [skins[k - 1][next], skins[k - 1][edge], skins[k][edge], skins[k][next]];
      if (side < 0) face.reverse();
      if (edge === 2 && side > 0 && k === 2) {
        panel(flap, face, [0, 2], "top", 2, { ...style, badge: ["top", 2] });
      } else if (edge === 3) {
        // The reflective edge travels on the wing bone. The actual lamps stay in the diffuser.
        flap.face(face, k === skins.length - 1 ? "#fff3cf" : "#b0bcc4");
      } else flap.face(face, edge === 2 ? "paint" : trim);
    }
  }
  flap.face(side > 0 ? skins[0] : [...skins[0]].reverse(), trim);
  flap.face(side > 0 ? [...skins.at(-1)!].reverse() : skins.at(-1)!, "#fff1cd");
}

function brakeWing(a: Assembly, p: Part, style: Style) {
  // Short triangular saddles sit directly on the rear engine deck.
  const dressed = style.number || style.glow;
  for (const s of [-1, 1])
    if (style.near || !dressed) p.hull([
      [-0.92, s * 0.36, 0.09, 0.25, 0.434],
      [-0.64, s * 0.36, 0.11, 0.24, 0.489],
      [-0.49, s * 0.36, 0.085, 0.24, 0.40],
    ], trim, false);
  const flap = a.part("wing", [0, 0.474, -0.655]);
  // A fork at the trailing edge leaves daylight between two swept, rising flukes.
  for (const s of [-1, 1]) {
    if (dressed) {
      sharkFluke(flap, s, style);
      continue;
    }
    casting(flap, [
      [-0.461, s * 0.674, 0.058, 0.077, 0.239],
      [-0.274, s * 0.438, 0.253, 0.018, 0.132],
      [-0.145, s * 0.276, 0.271, -0.005, 0.119],
      [0.057, s * 0.205, 0.182, -0.042, 0.028],
    ], { ...style, badge: s > 0 ? ["top", 2] : undefined }, (c, face, k) => {
      if (face === "front") return;
      if (face === (s > 0 ? "right" : "left")) {
        // The inward face of each fluke is its trailing edge in the chase view.
        c.rect(0, c.w, 0, c.h, k === 0 ? Ink.Body : Ink.Shadow);
        if (k === 0) {
          // Leave the dark lower edge and the centre fork visible from the chase camera.
          for (let x = 0; x < c.w; x++) {
            const edge = Math.floor(c.h * (0.22 + 0.70 * x / c.w));
            c.rect(x, x + 1, edge, c.h, Ink.Ivory);
          }
        }
        return;
      }
      if (face === "top" || face === "back") {
        c.rect(0, c.w, 0, c.h, k === 0 ? Ink.Ivory : Ink.Shadow);
        if (k === 0) return;
        for (let j = 0; j < c.h; j++) {
          const start = Math.floor(c.w * 0.32 + j * 0.5);
          const x = s > 0 ? start : c.w - start;
          c.rect(x - 2, x + 2, j, j + 1, Ink.Ivory);
        }
      } else c.rect(0, c.w, 0, Math.max(1, Math.round(c.h * 0.35)), Ink.Ivory);
    });
  }
  if (dressed) {
    // The race plate rides the fork. Fixed lights and pipes sit on the diffuser below its travel.
    flap.hull([[-0.30, 0, 0.173, -0.084, 0.119], [-0.14, 0, 0.19, -0.05, 0.14]], trim, false);
    rearNumber(flap, [0, 0.023, -0.315], 0.255, 0.188, 0.12);
    p.hull([[-1.076, 0, 0.383, 0.216, 0.425], [-0.90, 0, 0.365, 0.216, 0.436]], "#36404a", false);
    for (const side of [-1, 1]) {
      tailLamp(p, [side * 0.294, 0.389, -1.088], 0.189, 0.078, side * 0.055);
      // A fixed light rail follows the fork below its trailing edge. The fluke lifts clear under braking.
      const rail = style.near ? [[0.21, 0.397, -0.89], [0.47, 0.437, -1.023], [0.68, 0.586, -1.096]]
        : [[0.21, 0.397, -0.89], [0.68, 0.586, -1.096]];
      for (let i = 1; i < rail.length; i++) {
        const [x, y, z] = rail[i - 1], [xx, yy, zz] = rail[i];
        const strip: V[] = [[side * x, y - 0.021, z], [side * x, y + 0.006, z], [side * xx, yy + 0.006, zz], [side * xx, yy - 0.016, zz]];
        p.face(side > 0 ? strip : strip.reverse(), "glow");
      }
      for (const x of [0.050, 0.322]) {
        if (style.near) p.hull([[-1.125, side * x, 0.014, 0.105, 0.215], [-0.99, side * x, 0.022, 0.12, 0.25]], "#8995a0", false);
        else rearFace(p, [side * x, 0.16, -1.125], 0.03, 0.11, "#8995a0");
      }
      if (style.near) rearFace(p, [side * 0.149, 0.212, -1.105], 0.185, 0.022, "#8995a0");
    }
  }
}

// The lens wraps the narrowing cheek. Its high outside corner forms the brow.
function sharkEye(p: Part, side: number, style: Style) {
  const outline = [[0,0.25],[0.34,0],[0.83,0.16],[1,0.46],[0.88,1],[0.38,0.83],[0,0.55]];
  const lens = (u: number, v: number, inset: number): V => [
    side*(0.167+0.175*u-inset), 0.368+0.139*v+0.038*u, 1.12-0.23*u-inset,
  ];
  const front = outline.map(([u,v])=>lens(u,v,0));
  if (side<0) front.reverse();
  const base = outline.map(([u,v])=>lens(u,v,0.036));
  if (side<0) base.reverse();
  p.shell([base,front],()=>trim,false);
  panel(p,front,[0,1],"eye",0,{...style,density:style.near ? 67 : 33},c=>{
    c.rect(0,c.w,0,c.h,Ink.Hot,2.15);
    for (let x=0;x<c.w;x++) {
      const outward=(side>0 ? x+0.5 : c.w-x-0.5)/c.w;
      const lid=Math.floor(c.h*(0.41+0.52*outward));
      c.rect(x,x+1,lid,c.h,Ink.Shadow);
      if (outward>0.30 && outward<0.57) c.rect(x,x+1,1,lid,Ink.Shadow);
    }
  });
}

export function sharkRacer(a: Assembly, near: boolean, scheme: string, accent: string) {
  const style = racerStyle(a, near, near ? 31 : 9, scheme, accent);
  const p = a.fixed;
  rollingChassis(a, "sprint", near);
  p.hull([
    [style.number || style.glow ? -1.02 : -1.125, 0, 0.39, 0.105, style.number || style.glow ? 0.21 : 0.284],
    [-0.43, 0, 0.53, 0.084, 0.234],
    [0.48, 0, 0.51, 0.085, 0.22],
    [1.1, 0, 0.197, 0.114, 0.19],
  ], trim, false);
  for (const s of [-1, 1]) {
    bodywork(p, [
      [-0.545, s * 0.425, 0.17, 0.15, 0.494],
      [-0.34, s * 0.45, 0.187, 0.123, 0.568],
      [0.33, s * 0.45, 0.187, 0.123, 0.538],
      [0.54, s * 0.39, 0.133, 0.157, 0.383],
    ], { ...style, printFlank: s > 0 ? "left" : "right" }, [0], (c, face, k) => {
      const flank = face === "left" || face === "right";
      if (flank) c.rect(0, c.w, 1, Math.max(2, Math.ceil(c.h * 0.27)), Ink.Ivory);
      if (k === 1 && (flank || face === "top")) {
        // The number board sits aft; all three cuts stay visible ahead of it.
        for (let j = Math.floor(c.h * 0.24); j < c.h; j++) {
          for (const t of [0.59, 0.74, 0.89]) {
            const x = Math.floor(t * c.w - j * 0.25);
            c.rect(x, x + (near ? 2 : 1), j, j + 1, Ink.Shadow);
          }
        }
      }
      if (near && k === 0) seam(c, 0, 1, 0, c.h);
    });
    sharkEye(p, s, style);
    const outlet: V = [s * 0.17, 0.337, -1.04];
    if (style.number || style.glow) {
      // Flared metal lip and a recessed hot throat in each pipe.
      p.turn([s * 0.17, 0.326, -1.117], [0, 0, -1],
        [[-0.07, 0.078, "#46505b"], [0, 0.082, steel], [0, 0.061, "#343b47"], [-0.009, 0.047, "glow"]], near ? 10 : 5, false);
      tailLamp(p, [s * 0.17, 0.326, -1.109], 0.074, 0.060, 0, 0);
    } else p.turn(outlet, [0, 0, 1], [[0, 0.062, steel], [0.032, 0.061, trim], [0.26, 0.052, trim]], near ? 8 : 5, true, "start");
    a.socket(s > 0 ? "exhaustL" : "exhaustR", outlet);
    a.socket(s > 0 ? "numberLeft" : "numberRight", [s * 0.638, 0.348, -0.158]).rotation.y = s * Math.PI / 2;
  }
  bodywork(p, [
    [0.304, 0, 0.19, 0.157, 0.555],
    [0.61, 0, 0.298, 0.147, 0.545],
    [0.927, 0, 0.294, 0.143, 0.505],
    [1.125, 0, 0.211, 0.153, 0.412],
  ], { ...style, printDeck: true, density: near ? 56 : 11 }, [0], (c, face, k) => {
    if (face === "top") {
      if (near) seam(c, 0, c.w, 0, 1);
      if (k === 0) c.rect(1, c.w - 1, 1, 2, Ink.Steel);
      return;
    }
    const front = face === "front";
    if (face !== "left" && face !== "right" && !front) return;
    const lip = Math.max(1, Math.round(c.h * 0.21));
    const gum = Math.max(lip + 1, Math.round(c.h * (front ? 0.71 : 0.57)));
    c.rect(0, c.w, 0, lip, Ink.Ivory);
    c.rect(0, c.w, lip, gum, Ink.Shadow);
    const pitch = near ? 7 : 3;
    for (let x = 0; x < c.w; x++) {
      const d = Math.abs(x % pitch - Math.floor(pitch / 2));
      const bite = Math.max(0, gum - lip - d * (near ? 2 : 1));
      c.rect(x, x + 1, gum - bite, gum, Ink.Hot);
    }
    if (front) {
      c.rect(0, c.w, gum, c.h, Ink.Body, 0.8);
      for (const t of [0.17, 0.83]) {
        const x = Math.floor(c.w * t);
        c.rect(x - 1, x + 2, c.h - 2, c.h - 1, Ink.Shadow);
      }
    }
  });
  a.socket("numberFront", [0, 0.531, 0.7685]).rotation.x = -Math.atan2(0.317, 0.04);
  bodywork(p, [
    [-1.095, 0, 0.31, 0.18, 0.32],
    [-0.69, 0, 0.37, 0.19, 0.48],
    [-0.54, 0, 0.30, 0.19, 0.4],
  ], style, [0], (c, face) => {
    if (face === "back") {
      c.rect(0, c.w, 0, c.h, Ink.Iron);
      const lamp = Math.max(1, Math.floor(c.w / 5));
      for (const x of [1, c.w - lamp - 1]) c.rect(x, x + lamp, near ? 1 : 0, c.h, Ink.Glow);
    }
    if (face === "top" && near)
      for (let j = 2; j < c.h; j += 3) c.rect(1, c.w - 1, j, j + 1, Ink.Shadow);
  });
  brakeWing(a, p, style);
}
