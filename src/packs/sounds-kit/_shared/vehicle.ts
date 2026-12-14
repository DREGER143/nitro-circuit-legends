// Engine firing, gearbox transients, tyre contact and vehicle signals share one moving acoustic position.
import { doppler, distanceGain, engineRpm, firingHz, selectedGear, stereoPan, unit, voicing, type Motor } from "./engine";
import { Control, filter, gain, Sources, Tone } from "./nodes";
import type { ListenerSound, SoundBus, Surface, VehicleRecord, VehicleSound } from "./types";
import { Voice } from "./voice";

const roadColour: Record<Surface, readonly [number, number, number]> = {
  // Tread band (Hz), texture amplitude, adhesion (rubber squeal versus loose material).
  asphalt: [620, 0.12, 1], concrete: [870, 0.14, 0.91], pavement: [1030, 0.17, 0.80],
  cobble: [290, 0.28, 0.26], deck: [380, 0.20, 0.45], grass: [1650, 0.28, 0.03],
  dirt: [870, 0.37, 0.11], sand: [1320, 0.29, 0.06], water: [2810, 0.34, 0.09]
};
export function sirenFrequency(style: string, seconds: number) {
  if (style === "tokyo") {
    const phase = seconds % 1.36;
    // A high, rounded call slides down into a long answer and curls up at its end.
    return phase < 0.39 ? 1130 - 260 * Math.exp(-phase / 0.075)
      : 655 + 490 * Math.exp(-(phase - 0.39) / 0.15) + 42 * unit((phase - 1.06) / 0.30);
  }
  if (style === "european") return seconds % 1.22 < 0.61 ? 431 : 575;
  if (style === "middle-east") {
    const phase = seconds % 1.48;
    return phase < 0.20 || phase >= 0.45 && phase < 0.65 ? 960 : 682;
  }
  const yelp = seconds % 8 >= 4.8;
  const wave = Math.cos(2 * Math.PI * seconds * (yelp ? 2.75 : 0.51));
  return (yelp ? 908 : 835) - (yelp ? 282 : 335) * wave;
}

class Powertrain {
  private firing: Tone;
  private edge: Tone;
  private halfOrder: Tone;
  private cutoff: Control;
  private clatter: Control;
  private gear = -1;
  private shifted = -100;
  private started = 0;
  private running = false;
  private observed = false;
  private starter: Tone;
  private loadTime = -1;
  private intake = 0;
  private exhaust = 0;

  constructor(pool: Sources, out: AudioNode, offset: number, private readonly occupied: boolean) {
    const pipe = filter(pool.ctx, "lowpass", 700, 0.57, out);
    this.cutoff = new Control(pipe.frequency);
    this.starter = new Tone(pool, "triangle", filter(pool.ctx, "bandpass", 680, 1.1, out), 0.009);
    this.firing = new Tone(pool, "triangle", pipe);
    this.edge = new Tone(pool, "sawtooth", pipe);
    this.halfOrder = new Tone(pool, "sine", pipe);
    const envelope = gain(pool.ctx, 0, out);
    const injector = filter(pool.ctx, "bandpass", 1900, 1.5, envelope);
    const pulses = gain(pool.ctx, 0.58, injector);
    const pulseDepth = gain(pool.ctx, 0.48);
    pulseDepth.connect(pulses.gain);
    this.pulseRate = new Control(pool.oscillator("sawtooth", 40, pulseDepth).frequency);
    pool.hiss(pulses, offset);
    this.clatter = new Control(envelope.gain);
  }
  private pulseRate: Control;

  reset() {
    this.gear = -1;
    this.observed = false;
    this.running = false;
    this.loadTime = -1;
  }
  private rollingLoad(v: VehicleSound, time: number) {
    const pedal = unit(v.throttle);
    const elapsed = time - this.loadTime;
    // Keep the launch and brake lift immediate. Once rolling, a short pedal tap fills
    // the intake before it reaches the exhaust. A held pedal reaches its full level.
    const lag = 0.20 * unit((Math.abs(v.speed) - 0.5) / 2);
    // A gradual pedal stroke already has its own attack. Follow up to three strokes
    // per second directly once the previous transient has settled.
    const gradual = Math.abs(this.intake - this.exhaust) < 0.001 && Math.abs(pedal - this.exhaust) <= 3 * elapsed;
    const braking = v.brake > 0 && pedal === 0;
    if (this.loadTime < 0 || elapsed < 0 || !v.running || !v.grounded || lag === 0 || braking || gradual) {
      this.intake = this.exhaust = pedal;
    } else {
      // Exact step response of two equal first-order lags for this frame interval.
      const step = elapsed / lag;
      const decay = Math.exp(-step);
      this.exhaust = pedal + (this.exhaust - pedal + (this.intake - pedal) * step) * decay;
      this.intake = pedal + (this.intake - pedal) * decay;
    }
    this.loadTime = time;
    return this.exhaust;
  }
  update(v: VehicleSound, record: VehicleRecord, p: Motor, ratio: number, time: number, at: number) {
    const gear = selectedGear(v.speed, record.handling.topSpeed, p.gears, this.gear);
    if (this.gear >= 0 && this.gear !== gear) this.shifted = time;
    if (v.running && !this.running) this.started = this.observed ? time : time - 1;
    this.observed = true;
    this.running = v.running;
    this.gear = gear;
    const rpm = engineRpm(p, v.speed, record.handling.topSpeed, gear, v.throttle, v.grounded);
    const rev = unit((rpm - p.idle) / Math.max(1, p.redline - p.idle));
    const lope = (1 - rev) ** 2 * (0.1 + p.burble * 0.44);
    const beat = Math.sin(time * 28 + v.id) * Math.cos(time * 9.7);
    const catchUp = unit((time - this.started) / 0.32);
    const crank = v.running && p.cylinders ? (1 - catchUp) * (0.5 + 0.5 * Math.cos((time - this.started) * 51)) : 0;
    this.starter.set(380 + 590 * catchUp, 0.28 * crank, at);
    const fire = firingHz(rpm, p.cylinders) * ratio * (0.61 + 0.39 * catchUp) * (1 + beat * lope * 0.018);
    const cut = rev > 0.985 && v.throttle > 0.5 ? 0.85 + 0.15 * Math.sin(time * 82) : 1;
    const shiftDecay = record.handling.drive === "all" ? 0.085 : record.handling.drive === "rear" ? 0.071 : 0.058;
    const transfer = 1 - 0.60 * Math.exp(-Math.max(0, time - this.shifted) / shiftDecay);
    const misfire = 1 - v.damage * 0.47 * (0.5 + 0.5 * Math.sin(time * 37) * Math.sin(time * 11));
    const pedal = this.occupied ? this.rollingLoad(v, time) : unit(v.throttle);
    const load = pedal * (1 - rev * 0.20);
    const level = (0.14 + 0.175 * load + 0.061 * rev) * (1 + beat * lope) * cut * transfer * misfire;
    const rasp = p.brightness * (0.31 + 0.47 * load + v.damage * 0.29);
    this.firing.set(fire, level, at);
    this.edge.set(fire, level * rasp, at);
    this.halfOrder.set(fire * 0.5, level * p.burble * (1 - 0.32 * rev), at);
    const bodyColour = 1.09 - 0.32 * unit(Math.log2(1 + record.handling.mass / 450) / 4);
    this.cutoff.write((330 + 1620 * rev + 1440 * load) * p.brightness * bodyColour, at);
    this.pulseRate.write(fire, at);
    this.clatter.write((p.diesel * (0.10 + load * 0.12) + v.damage * 0.26) * cut, at);
    return v.running && p.cylinders ? level : 0;
  }
}

class Tyres {
  private grain: Control;
  private band: Control;
  private chatter: Control;
  private rhythm: Control;
  private squeal: Tone;
  private rub: Tone;
  private chain: Tone;
  private latch: Tone;
  private brakeAt = -100;
  private held = false;
  constructor(pool: Sources, out: AudioNode, offset: number) {
    const volume = gain(pool.ctx, 0, out);
    const colour = filter(pool.ctx, "bandpass", 820, 0.9, volume);
    const gate = gain(pool.ctx, 1, colour);
    const modulation = gain(pool.ctx, 0);
    modulation.connect(gate.gain);
    this.rhythm = new Control(pool.oscillator("sawtooth", 60, modulation).frequency);
    this.chatter = new Control(modulation.gain);
    pool.hiss(gate, offset);
    this.grain = new Control(volume.gain);
    this.band = new Control(colour.frequency);
    this.squeal = new Tone(pool, "sine", out);
    this.rub = new Tone(pool, "triangle", out);
    this.chain = new Tone(pool, "sawtooth", filter(pool.ctx, "bandpass", 1730, 1, out));
    this.latch = new Tone(pool, "triangle", out, 0.006);
  }
  reset() {
    this.held = false;
    this.brakeAt = -100;
  }
  update(v: VehicleSound, record: VehicleRecord, ratio: number, time: number, at: number) {
    const speed = Math.abs(v.speed);
    const moving = unit(speed / 4) * Number(v.grounded);
    const surface = roadColour[v.surface];
    const lock = Math.max(unit(v.slip), v.handbrake ? 0.82 : 0, unit((v.brake - 0.70) / 0.30) * 0.68);
    const skid = lock * moving;
    const rotation = speed / (2 * Math.PI * record.wheelRadius);
    const rough = v.surface === "cobble" || v.surface === "deck";
    const bike = record.variant.class === "bicycle";
    const freewheel = bike && v.throttle < 0.12;
    const crunch = moving * surface[1] * (0.27 + 0.69 * unit(speed / 22) + lock * 0.86);
    const squeal = skid * surface[2] * (record.handling.drive === "all" ? 0.28 : 0.33);
    const wobble = Math.sin(time * 39 + Math.sin(time * 16)) * 28;
    this.band.write((surface[0] + speed * 8 + skid * 290) * ratio, at);
    this.grain.write(crunch, at);
    this.rhythm.write(Math.max(1, rotation * (rough ? 11 : 21)) * ratio, at);
    this.chatter.write(rough ? 1 : 0.20 + skid * 0.60, at);
    this.squeal.set((780 + 390 * skid + wobble) * ratio, squeal, at);
    this.rub.set((rough ? 39 + rotation * 4 : 1420 + wobble * 1.8) * ratio,
      rough ? crunch * 0.42 : squeal * 0.20, at);
    this.chain.set(Math.max(1, rotation * (freewheel ? 31 : 17)) * ratio,
      bike ? moving * (freewheel ? 0.70 : 0.35) : 0, at);
    if (v.handbrake && !this.held) this.brakeAt = time;
    this.held = v.handbrake;
    const latch = 0.24 * Math.exp(-Math.max(0, time - this.brakeAt) / 0.044);
    this.latch.set(145 + latch * 1600, latch, at);
    return Math.max(crunch, squeal, latch, bike ? 0.2 * moving : 0);
  }
}

export class VehicleEmitter {
  readonly engine: Voice;
  readonly tyres: Voice;
  readonly horn: Voice;
  readonly siren: Voice;
  readonly voices: Voice[];
  private powertrain: Powertrain;
  private tread: Tyres;
  private reed: Tone;
  private air: Tone;
  private warning: Tone;
  private warningReed: Tone;
  private hornAir: Control;
  private pan: Control;
  private level: Control;
  private cabin: Control;
  private motorAndTyres: Control;
  private previousDistance = 0;
  private previousTime = -1;
  private sirenStart = 0;
  private sirenOn = false;
  id: number | null = null;
  seen = false;
  constructor(pool: Sources, out: AudioNode, bus: SoundBus, index: number) {
    const panner = pool.ctx.createStereoPanner();
    panner.connect(out);
    this.pan = new Control(panner.pan);
    const volume = gain(pool.ctx, 0, panner);
    this.level = new Control(volume.gain);
    const cabin = filter(pool.ctx, "lowpass", 14000, 0.65, volume);
    this.cabin = new Control(cabin.frequency);
    const road = gain(pool.ctx, 1, cabin);
    this.motorAndTyres = new Control(road.gain, 0.012);
    this.engine = new Voice(pool.ctx, bus, road);
    this.tyres = new Voice(pool.ctx, bus, road);
    this.horn = new Voice(pool.ctx, bus, cabin);
    this.siren = new Voice(pool.ctx, bus, cabin);
    this.voices = [this.engine, this.tyres, this.horn, this.siren];
    this.powertrain = new Powertrain(pool, this.engine.input, index * 0.171, bus === "player");
    this.tread = new Tyres(pool, this.tyres.input, 0.38 + index * 0.137);
    const bell = filter(pool.ctx, "lowpass", 2600, 0.68, this.horn.input);
    this.reed = new Tone(pool, "sawtooth", bell, 0.014);
    this.air = new Tone(pool, "triangle", bell);
    const breath = gain(pool.ctx, 0, bell);
    pool.hiss(filter(pool.ctx, "bandpass", 870, 1.1, breath), index * 0.21);
    this.hornAir = new Control(breath.gain);
    this.warningReed = new Tone(pool, "sine", this.siren.input, 0.009);
    this.warning = new Tone(pool, "sawtooth", filter(pool.ctx, "lowpass", 2250, 0.65, this.siren.input), 0.013);
  }
  clear() {
    this.id = null;
    for (let i = 0; i < this.voices.length; i++) this.voices[i].strength = 0;
  }
  update(v: VehicleSound, record: VehicleRecord, listener: ListenerSound, time: number, at: number, cabinOpen: boolean, underDriverHorn: boolean) {
    const own = listener.inside === v.id;
    const dx = v.position[0] - listener.position[0];
    const dy = v.position[1] - listener.position[1];
    const dz = v.position[2] - listener.position[2];
    const distance = own ? 0 : Math.hypot(dx, dy, dz);
    const fresh = this.id !== v.id;
    const shift = own || fresh ? 1 : doppler(distance, this.previousDistance, time - this.previousTime);
    const transmission = own ? 1 : distanceGain(distance);
    const open = record.variant.class === "bicycle" || record.variant.class === "scooter" || record.variant.class === "motorbike";
    this.cabin.write(own && !open && !cabinOpen ? 1530 : 15000 / (1 + distance * 0.035), at);
    this.pan.write(own ? 0 : stereoPan(dx, dz, listener.yaw), at);
    this.level.write(transmission, at);
    if (fresh) {
      this.powertrain.reset();
      this.tread.reset();
      this.sirenOn = false;
    }
    this.id = v.id;
    this.seen = true;
    this.previousTime = time;
    this.previousDistance = distance;
    const p = voicing(record);
    this.engine.strength = this.powertrain.update(v, record, p, shift, time, at);
    this.tyres.strength = this.tread.update(v, record, shift, time, at);
    const warning = own && v.horn && p.horn > 0;
    this.motorAndTyres.write(warning ? 0.175 : underDriverHorn ? 0.50 : 1, at);
    this.signals(v, record, p, shift, time, at, warning);
    for (let i = 0; i < this.voices.length; i++) this.voices[i].distance = distance;
  }
  private signals(v: VehicleSound, record: VehicleRecord, p: Motor, shift: number, time: number, at: number, warning: boolean) {
    const style = record.variant.style;
    const airHorn = p.horn < 200;
    const regional = style === "tokyo" ? 1.084 : style === "middle-east" ? 1.035 : style === "european" ? 1.06 : 1;
    const fundamental = p.horn * regional * shift;
    const level = v.horn && p.horn ? (warning ? 0.59 : 0.43) : 0;
    this.reed.set(fundamental, level * (airHorn ? 0.96 : 0.60), at);
    this.air.set(fundamental * (p.horn > 550 ? 2 : airHorn ? 1.498 : 1.243), level * 0.58, at);
    this.hornAir.write(airHorn ? level * 0.41 : 0, at);
    this.horn.strength = level;
    if (v.siren && !this.sirenOn) this.sirenStart = time;
    this.sirenOn = v.siren;
    this.siren.strength = v.siren ? 0.47 : 0;
    const age = Math.max(0, time - this.sirenStart);
    const note = sirenFrequency(style, age) * shift;
    const gate = style === "middle-east" && age % 1.48 > 1.07 ? 0.09 : 1;
    const levelAtEar = this.siren.strength * gate;
    this.warning.set(note, levelAtEar * (style === "tokyo" ? 0.28 : 0.91), at);
    const reed = style === "european" ? 1.498 : style === "tokyo" ? 1 : 2.01;
    this.warningReed.set(note * reed, levelAtEar * (style === "tokyo" ? 0.68 : style === "american" ? 0.04 : 0.32), at);
  }
}
