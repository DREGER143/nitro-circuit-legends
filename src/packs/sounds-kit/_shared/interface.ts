// Short control and notification sounds. Each skin keeps its register, articulation and tail length.
import type { Burst } from "./burst";
import type { SoundEvent } from "./types";
type Menu = Extract<SoundEvent, { kind: "ui" }>;
const skins = {
  signal: { pitch: 1, tail: 1, shape: "square" },
  neon: { pitch: 0.667, tail: 1.9, shape: "sine" },
  postcard: { pitch: 1.26, tail: 0.7, shape: "triangle" },
} as const;

export function interfaceCue(b: Burst, { name, skin }: Menu) {
  const { pitch, tail, shape } = skins[skin];
  const tone = (at: number, length: number, from: number, to: number, level: number) =>
    b.tone(at * tail, length * tail, from * pitch, to * pitch, level * (skin === "signal" ? 1.16 : 1.75), shape);
  // A short switch contact keeps the small controls audible even under tyres and a busy crossing.
  b.band(0, .082, 2640 * pitch, 1230 * pitch, .85, name === "tick" ? .54 : .72);
  switch (name) {
    case "press": return tone(0, .09, 630, 410, .22);
    case "back": return tone(0, .13, 510, 255, .25);
    case "confirm":
      tone(0, .08, 440, 448, .24);
      return tone(.075, .16, 660, 865, .27);
    case "tick": return tone(0, .065, 1330, 950, .24);
    case "star":
      tone(0, .13, 800, 1320, .26);
      return b.band(.04, .11, 510, 240, .75, .48);
    case "clear":
      tone(0, .105, 604, 610, .24);
      return tone(.13, .20, 890, 1050, .23);
    case "toast":
      tone(0, .08, 590, 570, .24);
      return tone(.09, .12, 775, 803, .24);
    case "slam":
      b.band(0, .14, 1270, 275, .7, .95);
      return tone(.01, .19, 160, 65, .46);
  }
}
