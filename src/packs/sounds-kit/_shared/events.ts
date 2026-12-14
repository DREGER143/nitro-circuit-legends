// Route the published one-shots to their buses. Item and street cues use short, stylized game sounds.
import { interfaceCue } from "./interface";
import { cue } from "./cues";
import { hit, hurt, mechanism, shot, spray, swing, toss } from "./items";
import { Burst } from "./burst";
import { jump, landing, roll, step } from "./feet";
import { bicycleBell, crash, door, driftBoost, gear, scrape } from "./vehicle-events";
import type { SoundBus, SoundEvent, VehicleRecord } from "./types";

export function eventBus(e: SoundEvent): SoundBus {
  switch (e.kind) {
    case "footstep":
    case "jump":
    case "landing":
    case "roll": return "feet";
    case "crash":
    case "scrape":
    case "hit":
    case "hurt":
    case "clatter": return "impacts";
    case "shot":
    case "dry-fire":
    case "reload":
    case "throw":
    case "spray":
    case "windup":
    case "swing": return "weapons";
    case "ui":
    case "cue":
    case "crossing-signal":
    case "police-radio": return "cues";
    case "gear":
    case "drift-boost":
    case "door":
    case "bicycle-bell": return "player";
  }
}

export function soundEvent(b: Burst, e: SoundEvent, records: ReadonlyMap<string, VehicleRecord>) {
  const car = "variant" in e ? records.get(e.variant) : undefined;
  switch (e.kind) {
    case "footstep": return step(b, e.surface, e.running);
    case "jump": return jump(b);
    case "landing": return landing(b, e.surface, e.speed);
    case "roll": return roll(b, e.surface);
    case "door":
      if (car) door(b, car, e.open);
      return;
    case "crash":
      if (car) crash(b, car, e.speed);
      return;
    case "drift-boost":
      if (car) driftBoost(b, car);
      return;
    case "gear":
      if (car) gear(b, car);
      return;
    case "scrape": return scrape(b, e.speed);
    case "bicycle-bell": return bicycleBell(b);
    case "ui": return interfaceCue(b, e);
    case "cue": return cue(b, e.name);
    case "police-radio":
      b.band(0, 0.19, 2050, 1200, 2, 0.37);
      b.tone(0.061, 0.10, 740, 532, 0.12, "sawtooth");
      b.tone(0.178, 0.091, e.urgent ? 940 : 681, 620, 0.10, "triangle");
      return;
    case "crossing-signal":
      b.tone(0, 0.10, e.style === "tokyo" ? 2040 : 1110, 1260, 0.18);
      b.tone(0.155, 0.11, 1510, 960, 0.16);
      return;
    case "shot": return shot(b, e);
    case "hit": return hit(b, e);
    case "hurt": return hurt(b, e.down);
    case "dry-fire":
    case "reload": return mechanism(b, e.item, e.kind === "reload");
    case "windup": return b.band(0, 0.31, 410, 1510, 0.74, 1.38, 0.14);
    case "swing": return swing(b, e.item);
    case "throw": return toss(b, e.item);
    case "spray": return spray(b, e.item, e.on);
    case "clatter":
      for (const [delay, level] of [[0, 0.71], [0.096, 0.53], [0.165, 0.41], [0.231, 0.26]]) {
        b.band(delay, 0.078, 1970, 980, 1.4, level);
        b.tone(delay, 0.13, 672, 590, level * 0.39, "triangle");
      }
      return;
  }
  e satisfies never;
}
