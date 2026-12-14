import { cutSail } from "../../models/sailcloth";
import { cabin, rail, ring as lifeRing, stencil, iron, ivory, alloy } from "../../models/workshop";
import { Shape, col, defineAsset, sel, str, type Vec3 } from "./_shared/modeling";
import { beam, cream, finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-boat",
  title: "Track Boat",
  summary: "V-hulled day sailer with a curved two-tone mainsail, or a shaded harbour launch.",
  tags: ["racing", "coast", "boat"],
  parameters: { kind: sel("Rig", "sailboat", ["sailboat", "motorboat", "pedalo"]), color: col("Livery", "#ed7351") },
  build(a, v) {
    const s = new Shape(),
      color = str(v, "color");
    if (str(v, "kind") === "pedalo") {
      // Twin floats taper to a bow. Two moulded seats face the splash guard over the pedal wheel.
      for (const x of [-0.74, 0.74]) {
        s.loft([[-1.78, 0.04, 0.28], [-1.58, 0.46, 0.39], [1.12, 0.46, 0.42],
          [1.84, 0.28, 0.19], [1.43, -0.12, 0.29], [-1.42, -0.17, 0.31]], color, x);
        s.box(x, 0.52, -0.25, 0.68, 0.22, 0.79, cream);
        s.beam([x, 0.54, -0.57], [x, 1.17, -0.71], 0.42, cream);
      }
      for(const side of [-1,1]){
        s.bevelBox(side*.74,.665,-.24,.57,.079,.68,.032,"#648a87");
        s.beam([side*1.06,.54,-.62],[side*1.06,.78,-.65],.045,alloy);
        s.tube([side*1.06,.78,-.65],[side*1.06,.78,.08],.035,.035,6,alloy);
        for(const q of [-1,1]){
          s.box(side*.74+q*.135,.64,.36,.12,.049,.14,iron);
          s.beam([side*.74+q*.08,.57,.45],[side*.74+q*.13,.64,.36],.038,alloy);
        }
      }
      s.tube([0,.76,.53],[0,1.03,.34],.036,.030,8,alloy);
      s.tube([-.20,1.03,.34],[.20,1.03,.34],.032,.032,8,iron);
      s.box(0, 0.36, -0.12, 2.12, 0.21, 1.93, color);
      s.bevelBox(0, 0.6, 0.92, 1.67, 0.53, 0.97, 0.19, cream);
      s.beam([-0.86, 0.55, -1.28], [-0.86, 2.08, -1.28], 0.08, "#50778b");
      s.slab([[-0.85, 2.11], [0, 1.91], [-0.85, 1.72]], -1.31, -1.25, color);
      finish(a, s, a.part("boat"));
      return;
    }
    const plan = [
      [0, 4.65],
      [1.23, 2],
      [1.46, -1.2],
      [1.13, -3.35],
      [-1.13, -3.35],
      [-1.46, -1.2],
      [-1.23, 2],
    ];
    const ring = (w: number, y: number) =>
      plan.map(([x, z]): Vec3 => [x * w, y + (0.18 * Math.max(0, z)) / 4.65, z * (0.78 + w * 0.22)]);
    const sailing = str(v, "kind") === "sailboat";
    const rings = [ring(0.46, -0.57), ...(sailing ? [ring(0.74, -0.045), ring(0.82, 0.10)] : []),
      ring(0.96, 0.37), ring(1, 0.59), ring(1, 0.71)];
    const hullTones = sailing ? ["#486a70", "#294b56", cream, color, "#a58258"] : [cream, color, "#a58258"];
    for (let i = 0; i < plan.length; i++) {
      const j = (i + 1) % plan.length;
      for (let k = 1; k < rings.length; k++)
        s.quad(
          rings[k - 1][i],
          rings[k - 1][j],
          rings[k][j],
          rings[k][i],
          [0, 0.3, 0],
          hullTones[k - 1],
        );
      const deck = rings[rings.length - 1];
      s.tri(deck[i], deck[j], [0, 0.73, 0], [0, 0, 0], "#e6cf9c");
    }
    s.box(0, 0.8, -1.45, 1.6, 0.22, 2.3, "#345767");
    if (sailing) {
      for(const n of [-1,1]){
        s.tube([n*1.18,.73,-1.27],[0,6.77,.68],.023,.023,5,alloy);
        s.tube([n*1.18,.75,1.42],[0,6.77,.68],.023,.023,5,alloy);
        rail(s,[[n*1.05,.71,-3.32],[n*1.27,.72,-2.03],[n*1.29,.74,-.63]],.44,alloy,.025);
        s.bevelBox(n*.72,.96,-1.45,.18,.09,1.65,.024,cream);
      }
      s.tube([0,.88,4.40],[0,8.26,.68],.023,.023,5,alloy);
      s.bevelBox(0,.93,-1.45,.88,.084,1.16,.028,'#677b77');
      beam(s, [0, 0.75, 0.68], [0, 8.32, 0.68], 0.09, "#d9d9c9");
      s.tube([0, 1.86, 0.62], [1.02, 2.01, -3.36], 0.115, 0.080, 8, "#886543");
      s.tube([0, 1.26, 0.64], [0.42, 1.92, -0.98], 0.040, 0.040, 6, alloy);
      cutSail(s, [0, 2.01, 0.60], [1.02, 2.13, -3.32], [0, 8.19, 0.62],
        0.34, 0.64, cream, color, "#b5a388", 0.65, 1);
      cutSail(s, [0, 1.09, 4.22], [0.28, 1.60, 0.86], [0, 6.11, 0.81],
        0.006, 0.43, color, cream, "#bd8c69", 0.27, 0.38);
      for (const n of [-1, 1]) {
        s.tube([n * 0.95, 0.75, -0.48], [n * 0.95, 0.97, -0.48], 0.11, 0.08, 8, iron);
        s.bevelBox(n * 0.83, 0.87, -1.38, 0.11, 0.15, 2.34, 0.032, "#aa825e");
      }
      s.tube([0, 0.93, -2.85], [0.16, 1.06, -1.74], 0.055, 0.038, 6, "#896744");
    } else {
      s.bevelBox(0, 1.18, 0.74, 2, 0.85, 2.05, 0.19, cream);
      cabin(s,{z:.70,w:1.98,d:2.19,sill:1.53,roof:2.21,topWidth:1.78,topDepth:1.84,
        rake:-.10,sidePanes:3,frontPanes:2,frame:cream,cap:color});
      for(const n of [-1,1]){
        rail(s,[[n*1.14,.72,-3.12],[n*1.35,.74,-1.82],[n*1.37,.74,-.83]],.47,alloy);
        rail(s,[[n*1.30,.76,1.55],[n*.94,.80,2.95],[n*.34,.88,4.04]],.45,alloy);
        s.bevelBox(n*.83,1.03,-2.04,.49,.27,1.59,.073,cream);
        lifeRing(s,[n*1.007,1.27,.47],.194,.055,'x','#c95e39',ivory);
        stencil(s,'18',[n*1.005,1.21,1.22],n>0?'+x':'-x',.045,iron);
      }
      s.bevelBox(0,.94,-3.58,.66,.67,.59,.12,iron);
      s.loft([[-3.89,.67,.19],[-3.42,.71,.19],[-3.45,-.18,.09],[-3.78,-.22,.09]],iron);

    }
    finish(a, s, a.part("boat"));
  },
});
