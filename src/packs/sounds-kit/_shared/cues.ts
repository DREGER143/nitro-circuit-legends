// Original feedback for jobs, money and interface actions.
import type { Burst } from "./burst";
import type { SoundEvent } from "./types";
type Name = Extract<SoundEvent, { kind: "cue" }>["name"];

export function cue(b: Burst, name: Name) {
  switch (name) {
    case "cash":
      for (const [at, hz] of [[0, 1690], [0.077, 2240]]) {
        b.tone(at, 0.23, hz, hz, 0.34);
        b.tone(at + 0.002, 0.10, hz * 2.38, hz * 2.37, 0.11);
      }
      return;
    case "pickup":
      b.tone(0, 0.18, 325, 1030, 0.41, "triangle", 0.018);
      b.tone(0.13, 0.12, 1380, 1250, 0.24);
      return;
    case "checkpoint":
      for (const [at, hz] of [[0, 523], [0.12, 523], [0.32, 784]]) {
        b.tone(at, 0.16, hz, hz, 0.40, "triangle");
        b.band(at, 0.040, 2240, 1070, 1.6, 0.31);
      }
      return;
    case "complete":
      for (const [at, hz] of [[0, 523], [0.102, 659], [0.204, 784], [0.35, 1047]]) {
        b.tone(at, 0.52, hz, hz, 0.34, "triangle", 0.016);
        b.tone(at, 0.48, hz * 1.5, hz * 1.5, 0.095, "sine", 0.022);
      }
      return;
    case "failed":
      b.tone(0, 0.32, 370, 269, 0.43, "triangle", 0.027);
      b.tone(0.23, 0.56, 232, 125, 0.49, "triangle", 0.047);
      return;
    case "busted":
      for (const at of [0, 0.21]) {
        b.tone(at, 0.22, 176, 172, 0.35, "sawtooth", 0.015);
        b.tone(at, 0.22, 249, 241, 0.26, "triangle", 0.015);
      }
      return;
    case "stunt-lost":
      return b.tone(0, 0.18, 260, 120, 0.38, "triangle");
    case "escaped":
      b.band(0, 0.39, 990, 3300, 1.7, 0.56, 0.13);
      b.tone(0.06, 0.27, 630, 1080, 0.31, "sine", 0.077);
      b.tone(0.30, 0.40, 1280, 1900, 0.22, "sine", 0.058);
  }
}
