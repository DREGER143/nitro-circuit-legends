import type { CarsEvent } from "../seams/cars";
import { audience, sound, unit, type Phrase } from "./synthesis";

function burst(p: Phrase, size: number, start: boolean) {
  const span = .20 + .095 * size;
  p.air(0, span, start ? 450 : 1550, start ? 1800 : 370, .85 + size * .23, .025, 1.8);
  p.note(.012, .09 + .026 * size, 170 + 10 * size, 55, .31 + .08 * size, .35);
  p.air(.016, .058, 2400, 800, .61, .002);
  if (size > 1) p.air(.095, .075, 900, 400, .24 * size, .004);
}

function paint(p: Phrase, key: string, n: number) {
  switch (key) {
    case "countdown": p.note(0, .145, 338, 338, .43, .28, .009, .5); break;
    case "go": p.note(0, .49, 676, 676, .51, .40, .012, .65); break;
    case "driftStart":
      p.air(0, .16, 445, 1600, .82);
      p.note(.01, .11, 173, 262, .28, .3); break;
    case "driftTier": {
      const pitch = [0, 440, 554.37, 698.46][n];
      p.note(0, .11, pitch * .75, pitch * .96, .40, .12 * n);
      p.note(.075, .19 + .033 * n, pitch, pitch, .41, .1 * n);
      if (n === 3) for (const t of [.018, .061, .12, .157]) p.air(t, .024, 2200, 1100, .76, .002);
      break;
    }
    case "driftBurst": case "startBoost": burst(p, n, key === "startBoost"); break;
    case "burst":
      burst(p, n, false);
      p.note(.052, .105, 330, 415, .27, .35);
      p.note(.135, .15, 415, 554, .25, .28); break;
    case "boostPad":
      p.note(0, .14, 1350, 185, .48, .43);
      p.note(.046, .22, 180, 520, .31, .25);
      p.air(.016, .39, 450, 2050, 1.12, .04); break;
    case "nitro": case "slipstream": {
      const nitro = key === "nitro";
      p.air(0, nitro ? .72 : .56, nitro ? 215 : 380, nitro ? 2300 : 1450, nitro ? 1.56 : 1.15, nitro ? .11 : .21, .65);
      p.note(.01, nitro ? .56 : .48, nitro ? 78 : 106, nitro ? 237 : 166, nitro ? .37 : .18, .16, .12, .9);
      break;
    }
    case "itemPickup":
      p.note(0, .12, 659, 659, .37, .17);
      p.note(.065, .22, 988, 988, .34, .20); break;
    case "rocket":
      p.air(0, .36, 320, 2850, 1.48, .033, 1.2);
      p.note(0, .16, 114, 320, .38, .45);
      p.air(.14, .36, 2600, 950, .93, .04); break;
    case "mine":
      p.note(0, .095, 157, 74, .60, .6);
      for (const hz of [369, 621, 1015]) p.note(.008, .21, hz, hz * .96, .17, .12);
      p.air(.09, .055, 1250, 450, .58); break;
    case "shockwave":
      p.note(0, .65, 114, 43, .84, .35, .012);
      p.note(.053, .69, 455, 315, .33, .18, .042);
      p.air(.013, .53, 790, 160, 1.36, .04); break;
    case "shield":
      for (const [i, hz] of [392, 494, 587, 784].entries()) p.note(i * .052, .32, hz * .97, hz, .26, .23, .022);
      break;
    case "shieldBlock":
      p.note(0, .24, 1175, 1110, .45, .26);
      p.note(.006, .17, 805, 790, .21); break;
    case "itemHit":
      p.note(0, .40, 139, 47, .87, .36);
      p.air(0, .46, 1850, 185, 1.67, .005);
      for (const t of [.069, .113, .166, .24, .31]) {
        p.air(t, .048, 1300 + p.random() * 1500, 700, .67 * (1 - 2 * t), .002);
        p.note(t, .042, 350 + p.random() * 520, 260, .19 * (1 - 2 * t), .48);
      }
      break;
    case "wall":
      p.note(0, .18, 109, 56, .70, .48);
      p.air(.01, .33, 1800, 760, 1.28, .008, 1.3);
      for (const t of [.054, .092, .125]) p.air(t, .055, 950, 480, .58, .002); break;
    case "bump":
      p.note(0, .16, 126, 63, .68, .47);
      p.note(.023, .14, 580, 541, .25, .40);
      p.note(.024, .1, 818, 775, .12); break;
    case "jump": p.air(0, .29, 670, 2200, 1.09, .062, .85); break;
    case "glide":
      // The fins open with a rising rush, then a soft held chord that floats for the glide and fades as it ends.
      p.air(0, .45, 520, 1900, 1.0, .05, .7);
      p.note(.06, 1.6, 392, 415, .22, .9, .25, 1.0);
      p.note(.08, 1.55, 587.33, 622.25, .14, .9, .3, 1.0);
      p.note(.1, 1.5, 783.99, 830.61, .07, .9, .35, 1.0);
      break;
    case "landing":
      p.note(0, .24, 111, 48, .78, .56);
      p.air(0, .093, 950, 190, 1.05, .004);
      p.note(.052, .17, 285, 137, .28, .82, .019);
      p.note(.18, .082, 137, 192, .13, .48); break;
    case "recover":
      p.air(0, .34, 370, 2000, 1.36, .22, .3);
      for (let i = 0; i < 4; i++) p.note(i * .062, .10, 270 + i * 110, 155 + i * 95, .26, .40, .018);
      break;
    case "overtake": case "overtaken": {
      const up = key === "overtake";
      p.air(0, .28, up ? 1150 : 720, up ? 360 : 210, 1.41, .045, 1);
      p.note(.003, .21, up ? 355 : 219, up ? 173 : 98, .32, .25, .036); break;
    }
    case "lap":
      p.note(0, .19, 523.25, 523.25, .40, .29);
      p.note(.15, .29, 659.25, 659.25, .42, .29); break;
    case "finalLap":
      for (const [i, hz] of [349.23, 440, 523.25].entries())
        p.note(i * .115, i === 2 ? .32 : .12, hz * .982, hz, .45, .88, .022, 1.1);
      break;
    case "lastWarning":
      // Last as the leader nears the line: two bursts of high pips over a heartbeat. Urgent, short and dry (no
      // glide up and down: never a siren); the pips sit above the music's lead, the thumps under its bass.
      for (const t of [0, .085, .36, .445]) {
        p.note(t, .06, 1245, 1238, .30, .55, .002, 2);
        p.note(t, .06, 880, 876, .14, .4, .002, 2);
      }
      p.note(0, .12, 76, 50, .66, .45);
      p.note(.17, .12, 72, 48, .52, .45);
      p.note(.36, .12, 76, 50, .66, .45);
      p.note(.53, .12, 72, 48, .52, .45);
      break;
    case "eliminated":
      // Knocked out: the engine coughs and dies (a falling tone and noise), three falling notes and a low thud.
      p.air(0, .5, 1400, 220, .85, .01, 1.5);
      p.note(0, .9, 220, 55, .34, .55, .01, 2);
      for (const [i, hz] of [392, 311.13, 261.63].entries())
        p.note(.12 + i * .2, i === 2 ? .62 : .18, hz, hz * (i === 2 ? .94 : .99), .36, .5, .012, i === 2 ? 2.4 : 1.2);
      p.note(.52, .3, 92, 44, .6, .4);
      break;
    case "hazardHit":
      // Struck by the track itself: a hollow rubbery bonk that bends up then down, and a scrape (not the item hit's
      // explosion and debris).
      p.note(0, .14, 175, 300, .52, .5, .002, 3);
      p.note(.06, .24, 300, 135, .40, .3);
      p.air(0, .28, 620, 300, .85, .004, 2.5);
      p.air(.08, .26, 3200, 1500, .34, .01, 2);
      break;
    case "finish":
      audience(p, n === 1 ? 1.78 : 1.32, n === 1 ? 22 : n === 2 ? 13 : 0, n === 3 ? 14 : 36);
      if (n === 1) for (const [i, hz] of [392, 523.25, 659.25, 783.99].entries()) {
        p.note(.012 + i * .135, i === 3 ? .52 : .16, hz * .989, hz, .45, .84, .017, 1.25);
        p.note(.022 + i * .135, i === 3 ? .48 : .15, hz * .75, hz * .75, .20, .59, .022);
      }
      break;
  }
}

const lengths: Record<string, number> = {
  countdown: .15, go: .5, driftStart: .17, boostPad: .42, nitro: .73, slipstream: .57,
  itemPickup: .3, rocket: .51, mine: .23, shockwave: .75, shield: .49, shieldBlock: .25,
  itemHit: .47, wall: .35, bump: .17, jump: .30, landing: .27, glide: 1.75, recover: .35,
  overtake: .29, overtaken: .29, lap: .45, finalLap: .56, burst: .50,
  lastWarning: .70, eliminated: 1.35, hazardHit: .42,
};

export function cueKey(event: CarsEvent) {
  if (event.type === "itemUse") return event.item ?? "";
  if (event.type === "finish") return "finish" + (event.place === 1 ? 1 : (event.place ?? 8) <= 3 ? 2 : 3);
  if (event.type === "driftTier" || event.type === "startBoost" || event.type === "driftBurst")
    return event.type + Math.round(1 + unit(((event.tier ?? 1) - 1) / 2) * 2);
  return event.type;
}

export function createCues(ctx: BaseAudioContext) {
  const cues = new Map<string, AudioBuffer>();
  function add(key: string, n: number, length: number, id = key) {
    cues.set(id, sound(ctx, id, length, p => paint(p, key, n)));
  }
  for (const [key, length] of Object.entries(lengths)) add(key, 2, length);
  for (const key of ["driftTier", "driftBurst", "startBoost", "finish"]) {
    for (let n = 1; n <= 3; n++)
      add(key, n, key === "finish" ? (n === 1 ? 1.8 : 1.35) : key === "driftTier" ? .38 : .21 + .095 * n, key + n);
  }
  return cues;
}
