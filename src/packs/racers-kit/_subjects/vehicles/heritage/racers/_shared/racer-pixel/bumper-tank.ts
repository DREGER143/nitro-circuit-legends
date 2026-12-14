import { type Assembly, type Part, type V, trim, steel, rubber } from "../modeling";
import { racerStyle, bodywork, casting, hatch, Ink, panel, seam, type Style } from "./panels";
import { rollingChassis } from "./rolling-chassis";
import { rearFace, rearNumber, tailLamp } from "./rear";

// Two concentric octagons leave an open centre for the suspension and tyres.
function bumperRing(p: Part, style: Style) {
  const outline = (x: number, z: number, cornerX: number, cornerZ: number) => [
    [-cornerX, -z], [cornerX, -z], [x, -cornerZ], [x, cornerZ],
    [cornerX, z], [-cornerX, z], [-x, cornerZ], [-x, -cornerZ],
  ];
  const outer = outline(0.85, 1.1, 0.704, 0.875);
  const inner = outline(0.804, 0.969, 0.677, 0.842);
  const at = ([x, z]: number[], y: number): V => [x, y, z];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const a = outer[i], b = outer[j], c = inner[j], d = inner[i];
    const bottom = 0.121, top = 0.324;
    const face = [at(a, bottom), at(a, top), at(b, top), at(b, bottom)];
    panel(p, face, [i === 2 || i === 6 ? 2 : 0, 1], "rubber", 0, style, (canvas) => {
      canvas.rect(0, canvas.w, 0, canvas.h, Ink.Shadow);
      canvas.rect(0, canvas.w, canvas.h - 1, canvas.h, Ink.Iron);
      if (style.near) {
        const rib = Math.floor(canvas.h * 0.34);
        canvas.rect(0, canvas.w, rib, rib + 1, Ink.Iron, 0.74);
        for (let x = 2; x < canvas.w; x += 6) canvas.set(x, canvas.h - 2, Ink.Chrome);
      }
    });
    p.face([at(a, top), at(d, top), at(c, top), at(b, top)], "#454c54");
    p.face([at(d, bottom), at(a, bottom), at(b, bottom), at(c, bottom)], rubber);
    p.face([at(c, bottom), at(c, top), at(d, top), at(d, bottom)], trim);
  }
}

function muffler(a: Assembly, s: number, near: boolean) {
  const side = s > 0 ? "L" : "R";
  const stack = a.part("stack" + side, [s * 0.579, 0.350, -0.807]);
  stack.turn([0, 0, 0], [0, 1, 0], near ? [
    [0, 0.116, trim], [0.043, 0.144, "#78818a"], [0.154, 0.144, trim],
    [0.168, 0.15, steel], [0.207, 0.135, trim],
  ] : [[0, 0.13, "#667079"], [0.205, 0.144, trim]], a.look.number || a.look.glow ? (near ? 8 : 4) : (near ? 10 : 6));
  // The short elbow points the smoke back where the boost socket can follow its shake.
  stack.turn([0, 0.216, 0.023], [0, 0, -1], near ? [
    [0, 0.124, trim], [0.091, 0.137, steel], [0.145, 0.131, "#b6bbbc"],
    [0.151, 0.094, "#444b52"], [0.119, 0.081, "#171a20"],
  ] : [[0, 0.122, trim], [0.151, 0.134, steel], [0.151, 0.089, rubber]], near ? 12 : 6, true, "end");
  a.socket("exhaust" + side, [0, 0.216, -0.128], stack);
}

export function bumperTank(a: Assembly, near: boolean, scheme: string, accent: string) {
  const style = racerStyle(a, near, near ? 26 : 6, scheme, accent);
  const p = a.fixed;
  rollingChassis(a, "heavy", near);
  p.hull([[-1.01, 0, 0.676, 0.138, 0.353], [-0.36, 0, 0.61, 0.105, 0.278],
    [0.96, 0, 0.63, 0.116, 0.336]], trim, false);
  bumperRing(p, style);
  for (const s of [-1, 1]) {
    bodywork(p, [
      [-0.91, s * 0.505, 0.17, 0.338, 0.502],
      [-0.46, s * 0.516, 0.223, 0.294, 0.627],
      [0.33, s * 0.516, 0.223, 0.292, 0.605],
      [0.875, s * 0.498, 0.168, 0.327, 0.487],
    ], { ...style, printFlank: s > 0 ? "left" : "right" }, [0, 2], (c, face, k) => {
      if (face !== "left" && face !== "right" && face !== "top") return;
      if (face === "top" && k === 0) {
        for (let y = 2; y < c.h - 1; y += 3) c.rect(1, c.w - 1, y, y + 1, Ink.Shadow);
      }
      if (!near) return;
      if (face === "top" && k !== 0) {
        hatch(c,0,c.w,1,c.h-1);
        for (const x of [1,c.w-2]) for (const y of [2,c.h-3]) c.set(x,y,Ink.Chrome);
        if (k === 1) {
          const start = Math.floor(c.h*0.58);
          c.rect(2,c.w-2,start,c.h-3,Ink.Shadow);
          for (let y=start+1; y<c.h-3; y+=3) c.rect(2,c.w-2,y,y+1,Ink.Steel);
        }
      }
      if (k === 1 && face !== "top") {
        const joint = Math.floor(c.w * 0.77);
        c.rect(joint, joint + 1, 1, c.h, Ink.Iron);
        c.rect(joint + 2, c.w - 1, c.h - 3, c.h - 2, Ink.Steel);
      }
      seam(c, 0, 1, 0, c.h);
      for (let x = 1; x < c.w; x += 5) c.set(x, c.h - 2, Ink.Chrome);
    });
    a.socket(s > 0 ? "numberLeft" : "numberRight", [s * 0.741, 0.457, -0.012]).rotation.y = s * Math.PI / 2;
    muffler(a, s, near);
  }
  // This continuous apron fills the space between the two corner stacks.
  casting(p, [[-1.058, 0, 0.702, 0.307, 0.489], [-0.754, 0, 0.69, 0.315, 0.531]],
    style, (c, face) => {
      if (face === "back") {
        c.rect(0, c.w, 0, c.h, Ink.Shadow);
        for (let x = 1; x < c.w - 1; x++) {
          if ((style.number || style.glow) && Math.abs(x + 0.5 - c.w / 2) < c.w * 0.33) continue;
          const offset = Math.floor(Math.abs(x + 0.5 - c.w / 2));
          for (let y = 1; y < c.h; y++) {
            if ((offset - y + 8) % (near ? 8 : 4) < (near ? 4 : 2)) c.set(x, y, Ink.Gold);
          }
        }
      } else if (face === "top" && near) {
        for (let x = 3; x < c.w - 2; x += 4) c.rect(x, x + 1, 2, c.h - 1, Ink.Iron);
      }
    });
  if (style.number || style.glow) {
    // Armoured lamp slots inboard of the mufflers and a raised enamel plate on the apron.
    p.hull([[-1.089, 0, 0.192, 0.309, 0.548], [-1.013, 0, 0.212, 0.326, 0.575]], "#4d5962", false);
    rearNumber(p, [0, 0.435, -1.091], 0.282, 0.212, 0, "#e8dbb7");
    for (const s of [-1, 1]) {
      for (const y of [0.370, 0.443])
        tailLamp(p, [s * 0.38, y, -1.069], 0.286, 0.051, 0, 0.22);
      if (near) for (const x of [0.25, 0.51])
        rearFace(p, [s * x, 0.404, -1.077], 0.019, 0.149, "#94a1a2");
    }
  }
  bodywork(p, [[0.294, 0, 0.257, 0.275, 0.614], [0.57, 0, 0.336, 0.246, 0.595],
    [0.972, 0, 0.594, 0.262, 0.538], [1.047, 0, 0.594, 0.292, 0.524]],
    { ...style, printDeck: true, badge: ["top", 1] }, [0, 2], (c, face, k) => {
      if (face === "top") {
        if (near) seam(c, 0, c.w, 0, 1);
        if (near && k === 1) {
          hatch(c, 0, c.w, 1, c.h-1);
          for (const side of [0.17,0.77]) {
            const x=Math.floor(c.w*side);
            c.rect(x,x+2,1,c.h-2,Ink.Iron);
            for (const y of [2,c.h-3]) c.set(x,y,Ink.Chrome);
          }
        }
        if (k === 2) {
          const pitch = near ? 7 : 4;
          for (let x=0; x<c.w; x++) for (let y=0; y<c.h; y++) {
            const chevron = Math.floor(Math.abs(x+0.5-c.w/2)) + y;
            c.set(x,y,chevron % pitch < pitch/2 ? Ink.Gold : Ink.Shadow);
          }
        }
      }
      if (face !== "front") return;
      c.rect(0, c.w, 0, c.h, Ink.Shadow);
      const eye = Math.max(1, Math.round(c.w * 0.19));
      for (const x of [1, c.w - eye - 1]) {
        c.rect(x, x + eye, Math.floor(c.h * 0.52), Math.max(1, c.h - 1), Ink.Glow);
        if (near) c.rect(x + 1, x + eye - 1, c.h - 2, c.h - 1, Ink.Hot);
      }
      const lower = Math.max(1, Math.floor(c.h / 2));
      for (let x = eye + 2; x < c.w - eye - 2; x += near ? 3 : 2)
        c.rect(x, x + 1, 0, lower + 1, Ink.Steel);
    });
  a.socket("numberFront", [0, 0.5735, 0.771]).rotation.x = -Math.atan2(0.402, 0.057);
}
