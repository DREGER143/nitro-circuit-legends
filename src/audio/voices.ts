import { Control } from "../packs/sounds-kit/_shared/nodes";
import type { CarsRacer } from "../seams/cars";
import { audience, sound, TAU, unit, type Phrase } from "./synthesis";

// Gearbox and four-stroke firing rates adapted from sounds-kit/_shared/engine.ts
// Each race body has its own idle, redline, gear spacing and exhaust colour.
const motors = {
  coupe:   { cylinders: 8, idle: 990, redline: 8650, gears: 7, brightness: 1.35, burble: .21 },
  hatch:   { cylinders: 4, idle: 880, redline: 6450, gears: 5, brightness: .99, burble: .12 },
  muscle:  { cylinders: 8, idle: 630, redline: 5450, gears: 4, brightness: .72, burble: .80 },
  tourer:  { cylinders: 6, idle: 720, redline: 5850, gears: 5, brightness: .74, burble: .10 },
  fastback: { cylinders: 8, idle: 800, redline: 6600, gears: 5, brightness: .95, burble: .62 },
  roadster: { cylinders: 4, idle: 900, redline: 7200, gears: 5, brightness: 1.12, burble: .25 },
  supercar: { cylinders: 10, idle: 1050, redline: 9200, gears: 7, brightness: 1.55, burble: .15 },
  rally:    { cylinders: 4, idle: 1080, redline: 7800, gears: 6, brightness: 1.22, burble: .55 },
  tuner:    { cylinders: 6, idle: 920, redline: 8100, gears: 6, brightness: 1.18, burble: .22 },
};
type Motor = keyof typeof motors;
const keys = ["kart", "scifi", ...Object.keys(motors)] as const;

function motorLoop(p: Phrase, key: string) {
  const motor = motors[key as Motor];
  let low = 0;
  for (let i = 0; i < p.samples.length; i++) {
    const t = TAU * i / p.samples.length;
    const pulse = 100 * t + .12 * Math.sin(5 * t) + .035 * Math.sin(13 * t);
    const white = 2 * p.random() - 1;
    low += .14 * (white - low);
    const seam = Math.min(1, i / 140, (p.samples.length - 1 - i) / 140);
    if (key === "scifi") {
      p.samples[i] = .44 * Math.sin(47 * t) + .24 * Math.sin(204 * t + .35 * Math.sin(t))
        + .19 * Math.sin(207 * t) + .10 * Math.sin(409 * t) + .52 * low * seam;
    } else if (key === "kart") {
      // One exhaust pulse per revolution. Alternate strong and weak pulses at low load.
      const buzz = .57 * Math.sin(pulse) + .30 * Math.sin(2 * pulse + .35)
        + .20 * Math.sin(3 * pulse) + .12 * Math.sin(5 * pulse) + .08 * Math.sin(8 * pulse);
      p.samples[i] = buzz * (.77 + .17 * Math.sin(pulse / 2) + .06 * Math.sin(7 * t)) + low * seam * .17;
    } else {
      p.samples[i] = .49 * Math.sin(pulse) + .26 * Math.sin(pulse / 2)
        + motor.brightness * (.22 * Math.sin(2 * pulse) + .11 * Math.sin(3 * pulse + .5))
        + motor.burble * .52 * Math.sin(pulse / 4) + .07 * Math.sin(5 * pulse);
    }
  }
}

/** Own the whole graph, including intermediate filters. The caller owns deps.output. */
export class Graph {
  readonly nodes: AudioNode[] = [];
  readonly loops: AudioBufferSourceNode[] = [];
  constructor(readonly ctx: BaseAudioContext) {}
  own<T extends AudioNode>(node: T) { this.nodes.push(node); return node; }
  gain(level: number, out: AudioNode) {
    const g = this.own(this.ctx.createGain());
    g.gain.value = level;
    g.connect(out);
    return g;
  }
  filter(type: BiquadFilterType, hz: number, q: number, out: AudioNode) {
    const f = this.own(this.ctx.createBiquadFilter());
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    f.connect(out);
    return f;
  }
  pan(out: AudioNode) {
    const p = this.own(this.ctx.createStereoPanner());
    p.connect(out);
    return p;
  }
  loop(buffer: AudioBuffer, out?: AudioNode, offset = 0) {
    const s = this.ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    if (out) s.connect(out);
    s.start(this.ctx.currentTime, offset);
    this.loops.push(s);
    return s;
  }
  removeLoop(s: AudioBufferSourceNode) {
    s.stop();
    s.disconnect();
    this.loops.splice(this.loops.indexOf(s), 1);
  }
  dispose() {
    for (const s of this.loops) { s.stop(); s.disconnect(); }
    for (const n of this.nodes) n.disconnect();
    this.nodes.length = this.loops.length = 0;
  }
}

export function materials(graph: Graph, mix: AudioNode) {
  const {ctx} = graph;
  const engines = new Map(keys.map(key => [key, sound(ctx, "motor-" + key, 1, p => motorLoop(p, key))]));
  const noise = graph.loop(sound(ctx, "air", 1.63, p => {
    for (let i = 0; i < p.samples.length; i++) p.samples[i] = p.random() * 2 - 1;
  }));
  const gravel = graph.loop(sound(ctx, "gravel", 1, p => {
    let low = 0;
    for (let i = 0; i < p.samples.length; i++) {
      const t = TAU * i / p.samples.length;
      low += .065 * (p.random() * 2 - 1 - low);
      p.samples[i] = .43 * Math.sin(53 * t + Math.sin(13 * t)) * (.7 + .3 * Math.cos(21 * t))
        + low * Math.min(1, i / 100, (p.samples.length - 1 - i) / 100);
    }
  }));
  // A common harmonic ladder. Each drifting car resonates a different partial according to its charge.
  const ladder = graph.loop(sound(ctx, "ladder", 1, p => {
    for (let i = 0; i < p.samples.length; i++) {
      const t = TAU * i / p.samples.length;
      // Slip-stick vibration from a loaded tyre, selected by the wheel channel's upper band.
      const rubber = Math.sin(1030 * t + 3.6 * Math.sin(13 * t) + 1.8 * Math.sin(21 * t));
      p.samples[i] = .18 * rubber * (.8 + .2 * Math.cos(7 * t)) + .25 * (Math.sin(220 * t) + Math.sin(330 * t) + Math.sin(440 * t)
        + Math.sin(550 * t) + Math.sin(770 * t));
    }
  }));
  const standLevel = graph.gain(0, mix);
  graph.loop(sound(ctx, "stands", 3.6, p => {
    audience(p, 3.4, 28, 16);
    p.air(0, 3.6, 900, 750, .7, .20, .3);
  }), standLevel);
  return {engines, noise, gravel, ladder, crowd: new Control(standLevel.gain, .12)};
}

type Materials = ReturnType<typeof materials>;

function band(graph: Graph, source: AudioNode, out: AudioNode, type: BiquadFilterType, hz: number, q: number) {
  const level = graph.gain(0, out);
  const colour = graph.filter(type, hz, q, level);
  source.connect(colour);
  return { level: new Control(level.gain), hz: new Control(colour.frequency) };
}

export class CarVoice {
  private readonly level: Control;
  private readonly pan: Control;
  private readonly exhaust: BiquadFilterNode;
  private readonly cutoff: Control;
  private readonly power: Control;
  private readonly slide;
  private readonly rubber;
  private readonly air;
  private readonly gravel;
  private readonly charge;
  private motor?: AudioBufferSourceNode;
  private rate?: Control;
  private key = "";
  private gear = -1;
  private previousThrottle = 0;
  private transient = 0;
  private shift = 0;

  constructor(private graph: Graph, private media: Materials, mix: AudioNode) {
    const pan = graph.pan(mix);
    this.pan = new Control(pan.pan);
    const channel = graph.gain(0, pan);
    this.level = new Control(channel.gain, .017);
    const amp = graph.gain(0, channel);
    this.power = new Control(amp.gain, .014);
    this.exhaust = graph.filter("lowpass", 720, .55, amp);
    this.cutoff = new Control(this.exhaust.frequency, .022);
    this.slide = band(graph, media.noise, channel, "bandpass", 990, 2);
    this.rubber = band(graph, media.ladder, channel, "bandpass", 1030, 9);
    this.air = band(graph, media.noise, channel, "bandpass", 650, .65);
    this.gravel = band(graph, media.gravel, channel, "lowpass", 550, .6);
    this.charge = band(graph, media.ladder, channel, "bandpass", 220, 16);
  }

  mute(at: number) { this.level.write(0, at); }

  update(r: CarsRacer, local: boolean, level: number, pan: number, at: number, dt: number) {
    const regular = r.class === "regular";
    const model: Motor = Object.hasOwn(motors, r.variant) ? r.variant as Motor : "coupe";
    const key = regular ? model : r.class;
    if (this.key !== key) {
      if (this.motor) this.graph.removeLoop(this.motor);
      this.motor = this.graph.loop(this.media.engines.get(key)!, this.exhaust, (r.seat * .137) % 1);
      this.rate = new Control(this.motor.playbackRate, regular ? .038 : .026);
      this.key = key;
      this.gear = -1;
    }
    const speed = Math.min(1.25, Math.abs(r.speedNorm));
    const boost = unit(r.boost.level), throttle = unit(r.throttle);
    this.transient = Math.max(this.transient * Math.exp(-dt * 16), throttle - this.previousThrottle);
    this.previousThrottle = throttle;
    this.shift *= Math.exp(-dt * 19);
    let rate: number, cutoff: number;
    if (regular) {
      const m = motors[model];
      const travel = unit(speed) * m.gears;
      const gear = Math.min(m.gears - 1, Math.floor(travel));
      if (this.gear < 0 || travel > this.gear + 1.035 || travel < this.gear - .13) {
        if (this.gear >= 0) this.shift = 1;
        this.gear = gear;
      }
      const base = this.gear === 0 ? 0 : .45 + .11 * this.gear / m.gears;
      const road = base + (1 - base) * unit(travel - this.gear);
      const load = Math.max(road, throttle * (r.airborne ? 1 : .14 * (1 - unit(speed))));
      const rpm = m.idle + (m.redline - m.idle) * load;
      rate = rpm * m.cylinders / 120 / 100 * (1 + .035 * boost + .018 * throttle);
      cutoff = (430 + 1450 * throttle + 360 * boost) * m.brightness;
    } else if (key === "kart") {
      rate = .46 + 1.40 * speed + .30 * throttle + .17 * boost + .21 * this.transient;
      cutoff = 590 + 970 * throttle + 320 * speed + 1200 * this.transient;
    } else {
      rate = .78 + .94 * speed + .14 * throttle + .33 * boost;
      cutoff = 500 + speed * 1280 + boost * 1650;
    }
    this.rate!.write(rate, at);
    this.power.write((.14 + throttle * .085 + boost * .047 + this.transient * .032) * (1 - .54 * this.shift), at);
    this.cutoff.write(cutoff, at);
    this.level.write(level, at);
    this.pan.write(pan, at);

    const hover = key === "scifi", sliding = r.drift.dir !== 0 && !r.airborne;
    const roadSpeed = unit(Math.abs(r.speed) / 25);
    const bend = Math.sin(at * 26 + r.seat) * .035;
    this.slide.hz.write((hover ? 1550 : 760) * (1 + .45 * speed + .18 * r.drift.charge + (sliding ? bend : 0)), at);
    this.rubber.level.write(sliding && !hover ? .42 * (.65 + .35 * roadSpeed) : 0, at);
    this.slide.level.write(sliding ? (hover ? .61 : .70) * (.55 + .45 * roadSpeed) : 0, at);
    this.gravel.level.write(r.surface === "rough" && !r.airborne ? .34 * roadSpeed : 0, at);
    this.gravel.hz.write(220 + 610 * speed, at);
    this.air.hz.write(315 + 620 * speed + (hover ? 730 * boost : 0), at);
    this.air.level.write((local ? .29 * roadSpeed * roadSpeed : 0) + (hover ? .18 * throttle + .69 * boost : 0), at);
    this.charge.hz.write(220 + 110 * Math.min(3, r.drift.tier), at);
    this.charge.level.write(sliding ? .19 + .14 * r.drift.charge : 0, at);
  }
}

export function projectileVoice(graph: Graph, media: Materials, mix: AudioNode) {
  const pan = graph.pan(mix);
  const rocket = band(graph, media.noise, pan, "bandpass", 1700, 1.1);
  const mine = band(graph, media.ladder, pan, "bandpass", 770, 20);
  return { pan: new Control(pan.pan), rocket, mine };
}
