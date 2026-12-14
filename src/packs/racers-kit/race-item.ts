// Toy racing pickups in metres. Animated pieces keep their pivots in the model at both distances.
import {
  type Assembly,
  defineAsset,
  detail,
  glow,
  ivory,
  type Part,
  sel,
  steel,
  trim,
  type V,
} from "./_shared/modeling";

const red = "#df463c",
  orange = "#ffac38",
  blue = "#347ed2",
  green = "#36b668";
const up: V = [0, 1, 0];

function rocket(a: Assembly, near: boolean) {
  const finClearance = (0.29 + 0.018) / Math.sqrt(2);
  const p = a.part("body", [0, finClearance, 0]);
  p.turn(
    [0, 0, 0],
    [0, 0, 1],
    [
      [-0.45, 0.092, trim],
      [-0.38, 0.113, steel],
      [-0.31, 0.132, ivory],
      [0.11, 0.144, red],
      [0.22, 0.14, ivory],
      [0.38, 0.079, red],
      [0.45, 0.025, red],
    ],
    near ? 12 : 6,
  );
  // Four blunt swept fins. Each is one thick, bevel-ended casting.
  for (let i = 0; i < 4; i++) {
    const t = ((i + 0.5) * Math.PI) / 2;
    const ring = (z: number, inner: number, outer: number): V[] =>
      [
        [inner, -0.023],
        [outer, -0.018],
        [outer, 0.018],
        [inner, 0.023],
      ].map(([r, w]) => [Math.cos(t) * r - Math.sin(t) * w, Math.sin(t) * r + Math.cos(t) * w, z]);
    p.shell(
      [ring(-0.41, 0.092, 0.29), ...(near ? [ring(-0.29, 0.1, 0.281)] : []), ring(-0.087, 0.12, 0.156)],
      (_, face) => (face === 1 ? ivory : red),
    );
  }
  p.turn(
    [0, 0, -0.449],
    [0, 0, -1],
    [
      [0, 0.074, trim],
      [0.002, 0.066, glow],
    ],
    near ? 12 : 5,
  );
}

function mine(a: Assembly, near: boolean) {
  const p = a.fixed,
    n = near ? 16 : 8;
  p.turn(
    [0, 0, 0],
    up,
    [
      [0, 0.23, trim],
      [0.031, 0.29, trim],
      [0.083, 0.3, red],
      [0.138, 0.25, red],
      [0.2, 0.16, trim],
      [0.216, 0.079, steel],
      [0.227, 0.064, glow],
    ],
    n,
  );
  const spikes = a.part("spikes", [0, 0.096, 0]);
  for (let i = 0; i < (near ? 8 : 5); i++) {
    const t = (i * Math.PI * 2) / (near ? 8 : 5),
      x = Math.cos(t),
      z = Math.sin(t);
    spikes.turn(
      [x * 0.223, 0, z * 0.223],
      [x * 0.39, 1, z * 0.39],
      [
        [0, 0.05, steel],
        [0.15, 0.012, ivory],
      ],
      near ? 6 : 3,
    );
  }
}

function burst(a: Assembly, near: boolean) {
  const p = a.fixed,
    n = 8;
  p.turn(
    [0, 0, 0],
    up,
    [
      [0, 0.091, trim],
      [0.028, 0.115, steel],
      [0.056, 0.108, blue],
      [0.259, 0.108, ivory],
      [0.286, 0.111, steel],
      [0.3, 0.082, trim],
      [0.35, 0.073, orange],
    ],
    n,
  );
  // Gold foil bolts on the alternating blue flats. Each face is flush with the sleeve.
  for (let i = 0; i < n; i += 2) {
    const a = (i * Math.PI) / 4,
      b = a + Math.PI / 4;
    const ink = (u: number, y: number): V => [
      -0.109 * ((1 - u) * Math.cos(a) + u * Math.cos(b)),
      y,
      0.109 * ((1 - u) * Math.sin(a) + u * Math.sin(b)),
    ];
    const tip = ink(0.09, 0.073),
      inner = ink(0.43, 0.146),
      elbow = ink(0.55, 0.174);
    p.face([ink(0.07, 0.146), inner, elbow, ink(0.94, 0.239), ink(0.47, 0.239)], orange);
    p.face([tip, ink(0.94, 0.174), elbow, inner], orange);
  }
  if (near) {
    p.turn(
      [0, 0.349, 0],
      up,
      [
        [0, 0.052, steel],
        [0.006, 0.05, trim],
        [0.007, 0.034, orange],
      ],
      12,
    );
  }
}

function shockwave(a: Assembly, near: boolean) {
  const p = a.fixed,
    n = near ? 16 : 8;
  p.turn(
    [0, 0, 0],
    up,
    [
      [0, 0.196, trim],
      [0.029, 0.247, trim],
      [0.053, 0.249, glow],
      [0.085, 0.249, trim],
      [0.103, 0.245, blue],
      [0.146, 0.179, ivory],
      [0.148, 0.134, trim],
      [0.123, 0.115, steel],
      [0.14, 0.08, glow],
    ],
    n,
  );
  if (near)
    for (let j = 0; j < 3; j++) {
      const t = (j * 2 * Math.PI) / 3;
      p.turn(
        [Math.cos(t) * 0.155, 0.148, Math.sin(t) * 0.155],
        up,
        [
          [0, 0.012, trim],
          [0.006, 0.011, trim],
        ],
        6,
      );
    }
}

function shield(a: Assembly, near: boolean) {
  const p = a.part("ring", [0, 0.044, 0]),
    n = near ? 24 : 12;
  // A through-hole with a luminous inner bevel. Three ceramic keys show the rotation.
  const profile = [
    [0.124, -0.03],
    [0.16, -0.044],
    [0.2, -0.016],
    [0.2, 0.016],
    [0.166, 0.044],
    [0.123, 0.026],
  ];
  const stations = [...profile, profile[0]].map(([r, y]) =>
    Array.from(
      { length: n },
      (_, i): V => [-Math.cos((i * 2 * Math.PI) / n) * r, y, Math.sin((i * 2 * Math.PI) / n) * r],
    ),
  );
  p.shell(
    stations,
    (band, i) => {
      if (band === 2 || band === 5) return glow;
      if (band === 0 || band === 1) return trim;
      return i % (n / 3) < (near ? 2 : 1) ? ivory : green;
    },
    false,
  );
}

const builders = { rocket, mine, burst, shockwave, shield };
export const { info, create } = defineAsset(
  "race-item",
  "Race Item",
  "Thrown and dropped racing items with working animation pivots.",
  { kind: sel("Kind", Object.keys(builders)), detail },
  (a, v) => builders[v.kind as keyof typeof builders](a, v.detail === "near"),
);
