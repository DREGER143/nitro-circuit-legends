import { type Assembly, type Part, type V, trim, steel } from "../modeling";
import { casting, Ink, panel, type Style } from "./panels";

export function headlamp(p: Part, sign: number, style: Style) {
  const x = sign * 0.321, y = 0.425, z = 0.774;
  const sides = style.near ? 10 : 5;
  const housing: [number, number, string][] = style.near ? [
    [0, 0.082, trim],
    [0.072, 0.118, "#687781"],
    [0.144, 0.118, "#20232b"],
    [0.151, 0.101, "#ffe0a3"],
    [0.16, 0.087, "#fffcf0"],
  ] : [
    [0, 0.082, trim],
    [0.14, 0.118, "#20232b"],
    [0.15, 0.102, "#ffe0a3"],
    [0.16, 0.087, "#fffcf0"],
  ];
  p.turn([x, y, z], [0, 0, 1], housing, sides, false);
  const lens: V[] = Array.from({ length: sides }, (_, i) => {
    const angle = 2 * Math.PI * i / sides;
    return [x + 0.087 * Math.cos(angle), y + 0.087 * Math.sin(angle), z + 0.16];
  });
  panel(p, lens, [0, 1], "front", 0, { ...style, density: style.near ? 54 : 24 }, (c) => {
    c.rect(0, c.w, 0, c.h, Ink.Hot, 2.4);
    for (let i = 0; i < c.w; i++) {
      const outward = sign > 0 ? i : c.w - 1 - i;
      const brow = Math.floor(c.h * (0.54 + 0.38 * outward / (c.w - 1)));
      c.rect(i, i + 1, brow, c.h, Ink.Shadow);
    }
  });
}

// Local origin is the top of the crankcase. The middle outlet of each bank carries its plume.
export function supercharger(a: Assembly, style: Style) {
  const motor = a.part("exhaust", [0, 0.47, -0.75]);
  casting(motor, [
    [-0.196, 0, 0.222, 0.106, 0.333],
    [0.105, 0, 0.204, 0.035, 0.277],
  ], style, (c, face) => {
    c.rect(0, c.w, 0, c.h, Ink.Chrome);
    if (face === "back" || face === "front") {
      c.rect(1, c.w - 1, 1, c.h - 1, Ink.Shadow);
      for (let i = 3; i < c.w - 2; i += 3) c.rect(i, i + 1, 1, c.h - 1, Ink.Steel);
    } else if (face === "top") c.rect(1, c.w - 1, 1, c.h - 1, Ink.Steel);
    else {
      c.rect(0, c.w, 0, 1, Ink.Iron);
      c.rect(2, 4, 0, c.h, Ink.Shadow);
    }
  }, steel);
  motor.box([0, 0.073, -0.055], [0.294, 0.16, 0.21], "#687680");
  // One continuous rubber loop links the lower crank pulley to the scoop drive.
  const beltFace = (x: number): V[] => [
    [x, -0.043, -0.035], [x, 0.022, -0.078], [x, 0.216, -0.054],
    [x, 0.247, 0.003], [x, 0.195, 0.044], [x, -0.008, 0.023],
  ];
  const belt = [beltFace(0.156), beltFace(0.231)];
  motor.shell(belt, () => trim, false);
  panel(motor, belt[1], [2, 1], "left", 0, style, c => {
    c.rect(0, c.w, 0, c.h, Ink.Shadow);
    for (const y of [1, c.h - 3]) c.rect(1, c.w - 1, y, y + 2, Ink.Steel);
  });
  for (const side of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      const x = side * (0.292 + i * 0.132);
      const mouth: V = [x, 0.088 + i * 0.059, -0.221 + i * 0.016];
      // Sweep the tube out from the block, levelling off to a rear-facing mouth.
      const n = style.near ? 8 : 4;
      const ring = (cx: number, cy: number, cz: number, radius: number): V[] =>
        Array.from({ length: n }, (_, j) => {
          const t = 2 * Math.PI * j / n;
          return [cx + radius * Math.cos(t), cy - radius * Math.sin(t), cz];
        });
      const [mx, my, mz] = mouth;
      const rings = [ring(side * (0.20 + i * 0.053), -0.097, 0.098 + i * 0.075, 0.06)];
      if (style.near) rings.push(ring(mx - side * 0.03, my - 0.026, mz + 0.074, 0.057));
      if (style.near) rings.push(ring(mx, my, mz + 0.027, 0.074));
      rings.push(ring(mx, my, mz, 0.074),
        ring(mx, my, mz, 0.054), ring(mx, my, mz + 0.009, 0.040));
      if (!style.near && (style.glow || style.number)) {
        // At this distance the four-sided mouth supplies the entire luminous aperture.
        motor.shell(rings.slice(0, -2), () => steel, false);
        if (style.glow) motor.hotLens(rings.at(-3)!);
        else {
          motor.shell(rings.slice(-3, -1), () => "glow", false);
          motor.face(rings.at(-2)!, trim);
        }
      } else {
        motor.shell(rings, (band, facet) => {
          const fromEnd = rings.length - band;
          if (fromEnd === 2) return "glow";
          if (fromEnd === 3) return "#e5eded";
          if (style.near && fromEnd === 4) return "#465260";
          return facet < 2 ? "#f1f5ee" : facet < n / 2 ? steel : "#55626d";
        }, false);
        if (style.glow) motor.hotLens(rings.at(-1)!);
        else motor.face(rings.at(-1)!, "#23252b");
      }
      if (i === 1) a.socket(side > 0 ? "exhaustL" : "exhaustR", mouth, motor);
    }
  }
}

export function powerBlock(p: Part, style: Style) {
  casting(
    p,
    [
      [-0.96, 0, 0.286, 0.22, 0.49],
      [-0.59, 0, 0.25, 0.24, 0.54],
    ],
    style,
    (c, face) => {
      c.rect(0, c.w, 0, c.h, Ink.Iron);
      if (face === "top") c.rect(1, c.w - 1, 0, c.h, Ink.Steel);
      else if (style.near) {
        for (let j = 1; j < c.h; j += 2) c.rect(1, c.w - 1, j, j + 1, Ink.Steel);
        if (face === "back" && !style.number) {
          const x = Math.floor((c.w - 7) / 2);
          c.rect(x - 1, x + 8, 0, c.h, Ink.Shadow);
          // Flame badge, drawn from the base upwards.
          ["..ooo..", ".ooYoo.", ".oYYYo.", ".ooYYoo", "..oo.oo", "...o..o"].forEach((row, j) => {
            for (let i = 0; i < row.length; i++) {
              if (row[i] !== ".") c.set(x + i, j + 1, row[i] === "Y" ? Ink.Gold : Ink.Fire);
            }
          });
        }
      }
    },
    steel,
  );
  if (style.near) {
    p.turn(
      [0, 0.5, -0.78],
      [0, 1, 0],
      [
        [0, 0.105, trim],
        [0.05, 0.15, steel],
        [0.09, 0.15, "#e8dfcb"],
      ],
      10,
    );
    p.hull(
      [
        [-0.87, 0.35, 0.05, 0.18, 0.32],
        [-0.61, 0.34, 0.042, 0.14, 0.33],
      ],
      "#57636d",
      false,
      trim,
    );
  }
}

export function jetNozzle(p: Part, at: V, near: boolean) {
  const sides = near ? 12 : p.look.number || p.look.glow ? 6 : 8;
  const [x, y, z] = at;
  const rim = (sector: number, radius: number, depth: number): V => {
    const angle = (2 * Math.PI * sector) / sides;
    return [x + radius * Math.cos(angle), y - radius * Math.sin(angle), z + depth];
  };
  const profile: [number, number, string][] = near ? [
    [0.36, 0.34, trim],
    [0.23, 0.39, "#96a5ad"],
    [0.195, 0.39, "#343c46"],
    [0.078, 0.39, "#677784"],
    [0.035, 0.398, "#d4dedd"],
    [0, 0.398, "#d4dedd"],
    [0, 0.353, "#20232b"],
    [0.028, 0.308, "#39434f"],
    [0.05, 0.275, "#20232b"],
  ] : [
    [0.23, 0.37, "#5c6874"],
    [0, 0.398, "#d4dedd"],
    [0, 0.345, "#20232b"],
    [0.05, 0.275, "#20232b"],
  ];
  const rings = profile.map(([depth, radius]) => Array.from({ length: sides }, (_, i) => rim(i, radius, depth)));
  p.shell(rings, (band, facet) => near && band === 2 && facet % 3 !== 0 ? "#20232b" : profile[band][2], false);
  // The small ceramic igniter stays white inside the seat-tinted exhaust.
  // Its face sits proud of the luminous cone, with no coplanar triangles.
  if (p.look.glow) p.hotLens(rings.at(-1)!);
  else if (near) {
    const pin = Array.from({ length: 8 }, (_, i) => rim(i * sides / 8, 0.081, 0.021));
    const hot = p.buffer("lit");
    for (let i = 0; i < pin.length; i++) {
      hot.pos.push(x, y, z + 0.006, ...pin[i], ...pin[(i + 1) % pin.length]);
      hot.col.push(3.2, 3.1, 2.8, 1.6, 1.4, 1.2, 1.6, 1.4, 1.2);
    }
  }
  const core = p.buffer("glow");
  for (let i = 0; i < sides; i++) {
    if (!p.look.glow) {
      core.pos.push(x, y, z + 0.034, ...rings.at(-1)![i], ...rings.at(-1)![(i + 1) % sides]);
      core.col.push(1, 1, 1, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55);
    }
    if (near && i % 2 === 0) {
      p.face([rim(i, 0.336, 0.01), rim(i + 0.55, 0.336, 0.01),
        rim(i + 1.05, 0.216, 0.032), rim(i + 0.65, 0.216, 0.032)], "#20232b");
    }
  }
}
