// All four lift systems carry their weight on illuminated keels. Stations are in vehicle space.
import { lookControls } from "./_shared/racer-pixel/look";
import {
  Assembly,
  defineAsset,
  detail,
  schemes,
  glow,
  ivory,
  type Part,
  type Section,
  sel,
  trim,
  type V,
} from "./_shared/modeling";
import { needleJet, needleDeck, needleFlank } from "./_shared/racer-pixel/needle-jet";
import { armouredHauler, haulerDeck, haulerNose } from "./_shared/racer-pixel/armoured-hauler";
import { arrowDeck, arrowNose, arrowWedge } from "./_shared/racer-pixel/arrow-wedge";
import { twinJet } from "./_shared/racer-pixel/twin-jet";
import { racerStyle, bodywork, seam, Ink, type Style } from "./_shared/racer-pixel/panels";
import { craftLayouts } from "./_shared/layouts";
import { bucket, pedal } from "./_shared/cockpit";

type Variant = keyof typeof craftLayouts;
type Side = 1 | -1;
const sideName = (s: Side) => (s === 1 ? "L" : "R");

function keel(p: Part, x: number, h: number, rear: number, front: number, w: number) {
  // Bevels wrap the glowing sole up both sides. Ends ramp into the armoured casting.
  p.hull(
    [
      [rear, x, w * 0.7, h + 0.018, h + 0.13],
      [rear + 0.1, x, w, h, h + 0.13],
      [front - 0.12, x, w, h, h + 0.13],
      [front, x, w * 0.55, h + 0.035, h + 0.14],
    ],
    glow,
    false,
  );
}


export const { info, create } = defineAsset(
  "racer-craft",
  "Hover Racing Craft",
  "Open-cockpit anti-gravity racer with illuminated keels and hinged brake vanes.",
  { variant: sel("Variant", Object.keys(craftLayouts)), detail, ...schemes, ...lookControls },
  (a, v) => {
    const variant = v.variant as Variant,
      near = v.detail === "near",
      p = a.part("body");
    const {
      hoverHeight: h,
      seat: [, hip, hz],
      hands: [hx, hy, handZ],
    } = craftLayouts[variant];
    const wide = variant === "heavy",
      four = variant === "wedge";
    const noseStart = hz + 0.8;
    const nose: Section[] = four
      ? arrowNose
      : wide
        ? haulerNose
        : [
            [noseStart, 0, 0.35, h + 0.09, h + 0.52],
            [noseStart + 0.34, 0, 0.34, h + 0.1, h + 0.48],
            [variant === "dart" ? 1.48 : 1.75, 0, 0.066, h + 0.18, h + 0.26],
          ];
    if (variant === "dart") nose.push([2.36, 0, 0.024, 0.582, 0.614]);
    const jetStyle = racerStyle(a, near, near ? 18 : 7, String(v.scheme), String(v.accent));
    const deck: Style = { ...jetStyle, printDeck: true, badge: wide || four ? ["top", 1] : undefined };
    if (wide) bodywork(p, nose, { ...deck, density: near ? 26 : 8 }, [0], haulerDeck);
    else if (four) bodywork(p, nose, { ...deck, density: near ? 24 : 7 }, [0], arrowDeck);
    else if (variant === "dart") bodywork(p, nose, deck, [1], needleDeck);
    else
      bodywork(p, nose, deck, [1], (c, face, k) => {
        if (near && k === 1 && face !== "top") seam(c, 0, 1, 0, c.h);
        if (face === "top") {
          c.rect(0, 1, 0, c.h, Ink.Ivory);
          if (k === 0) {
            c.rect(1, c.w - 1, 1, c.h - 1, Ink.Shadow);
            c.rect(2, c.w - 2, 2, c.h - 2, Ink.Glass);
          }
        }
      });
    const mid = (i: number) => (nose[1][i] + nose[2][i]) / 2;
    a.socket("numberFront", [0, mid(4) + 0.009, mid(0)], p).rotation.x = -Math.atan2(
      nose[2][0] - nose[1][0],
      nose[1][4] - nose[2][4],
    );
    // Continuous floor under the pilot, with a narrowed tail on the rail craft and wedge.
    const back = wide ? -1.54 : four ? -1.59 : variant === "dart" ? -1.26 : -1.1;
    p.hull(
      [
        [back, 0, wide ? 0.99 : 0.27, h + 0.09, h + 0.34],
        [hz - 0.29, 0, wide ? 1 : four ? 0.73 : 0.4, h + 0.08, hip - 0.028],
        [noseStart + 0.09, 0, wide ? 0.94 : four ? 0.66 : 0.39, h + 0.09, hip - 0.037],
      ],
      trim,
      near,
    );
    bucket(p, [0, hip, hz], near);
    a.socket("seat", [0, hip, hz], p);
    a.socket("camera", [0, hip + 0.99, hz - 0.48], p);
    for (const s of [1, -1] as const) {
      const side = sideName(s),
        cheek: Section[] = [
          [
            back + 0.025,
            s * (wide ? 0.54 : 0.32),
            wide ? 0.34 : four ? 0.21 : 0.11,
            h + 0.12,
            h + (wide ? 0.61 : 0.44),
          ],
          [
            hz - 0.24,
            s * (wide ? 0.64 : four ? 0.57 : 0.385),
            wide ? 0.29 : four ? 0.23 : 0.095,
            h + 0.12,
            hip + (wide ? 0.38 : 0.2),
          ],
          [
            noseStart + 0.25,
            s * (wide ? 0.63 : four ? 0.48 : 0.33),
            wide ? 0.28 : four ? 0.17 : 0.095,
            h + 0.13,
            h + (wide ? 0.65 : 0.43),
          ],
        ];
      bodywork(p, cheek, { ...jetStyle, density: variant === "dart" && near ? 32 : jetStyle.density,
        printFlank: variant === "dart" ? (s > 0 ? "left" : "right") : undefined }, [0], (c, face, k) => {
        if (variant === "dart") needleFlank(c, face, k);
        if (near && k === 1 && face !== "top") seam(c, 0, 1, 0, c.h);
        if (face === "top") c.rect(0, 1, 0, c.h, Ink.Ivory);
        if (near && face === "back") {
          c.rect(0, c.w, 1, c.h - 1, Ink.Shadow);
          for (let j = 2; j < c.h - 1; j += 2) c.rect(1, c.w - 1, j, j + 1, Ink.Steel);
        }
      });
      p.hull(
        [
          [handZ - 0.05, s * (hx + 0.048), 0.089, hip - 0.07, hy - 0.125],
          [handZ + 0.13, s * (hx + 0.064), 0.093, hip - 0.055, hy - 0.16],
        ],
        trim,
        false,
      );
      const grip = a.part("grip" + side, [s * hx, hy - 0.16, handZ + 0.04], p);
      grip.rod([0, 0, 0], [0, 0.174, -0.043], 0.033, trim, near ? 8 : 4);
      if (near) grip.box([0, 0.17, -0.043], [0.057, 0.022, 0.048], ivory);
      a.socket("hand" + side, [0, 0.16, -0.04], grip);
      const foot: V = [s * 0.14, hip + 0.028, hz + 0.7];
      a.socket("foot" + side, foot, p);
      if (near) pedal(p, foot);
      if (variant === "dart") {
        keel(p, s * 0.32, h, -1.76, -0.96, 0.18);
        keel(p, s * 0.32, h, 0.27, 1.12, 0.12);
        needleJet(a, p, s, jetStyle);
      } else if (four) arrowWedge(a, p, s, jetStyle);
      else if (wide) armouredHauler(a, p, s, jetStyle);
      else twinJet(a, p, s, jetStyle);
    }
  },
);
