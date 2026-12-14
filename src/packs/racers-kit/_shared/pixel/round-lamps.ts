// Sealed beams sit proud of the grille. The offset between the rim and the lens catches daylight.
import type { Point } from "./baker";
import type { Face } from "./boxy";
import type { BodyProfile } from "./profile";
import { P } from "./parts";

export interface RoundBeams {
  centres: number[]; // Fractions of the half width.
  radius: number;
  drop: number; // Lens centre below the nose height.
}
export function roundLamps(B: BodyProfile, beams: RoundBeams, mid: boolean, emit: (f: Face) => void, flat = false) {
  const n = mid ? 8 : 12;
  for (const side of [-1, 1]) for (const centre of beams.centres) {
    const x = B.W * 0.5 * centre, cy = B.top(1) - beams.drop;
    let u = 1;
    while (u > 0.84 && B.halfW(u) < x - beams.radius) u -= 0.005;
    const front = B.zOf(u) - 0.017;
    const point = (i: number, scale: number, offset: number): Point => {
      const angle = (i + 0.5) * 2 * Math.PI / n;
      return [x * side + Math.cos(angle) * beams.radius * scale,
        cy + Math.sin(angle) * beams.radius * scale, front + offset];
    };
    if (flat) {
      emit({mount:"bumperFront", part:P.Head, normal:[0,0,-1],
        points: [0,2,4,6].map(i => point(i, .79, -.019))});
      continue;
    }
    for (let i = 0; i < n; i++) {
      const a = point(i, 1, 0), b = point(i + 1, 1, 0);
      const inner = point(i, 0.79, -0.011), next = point(i + 1, 0.79, -0.011);
      if (!mid) emit({ mount: "bumperFront", part: P.Trim, normal: [a[0] - x * side, a[1] - cy, 0],
        points: [a,b,point(i+1,1,0.16),point(i,1,0.16)] });
      emit({ mount: "bumperFront", part: P.Chrome, points: [a,b,next,inner], normal: [0,0,-1] });
      emit({ mount: "bumperFront", part: P.Head, lampGroup: "beam" + (x * side), shade: i >= n / 2 ? 2 : 4,
        points: [inner,next,[x * side,cy,front - 0.019]], normal: [0,0,-1] });
    }
  }
}
