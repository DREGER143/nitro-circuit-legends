// Independently controlled bus trims and ducking envelopes feed one stereo master.
import { Control, filter, gain } from "./nodes";
import { unit } from "./engine";
import { SOUND_BUSES, type SoundBus } from "./types";

export type Levels = Partial<Record<SoundBus | "master", number>>;
export const defaultLevels = () => ({ master: 1, cues: 1, weapons: 1, impacts: 1, player: 1, vehicles: 1, feet: 1, city: 1 });
export const busCounts = () => ({ cues: 0, weapons: 0, impacts: 0, player: 0, vehicles: 0, feet: 0, city: 0 });

function dip(node: GainNode, at: number, target: number, duration: number) {
  node.gain.cancelAndHoldAtTime(at);
  node.gain.setTargetAtTime(target, at, 0.005);
  node.gain.setTargetAtTime(1, at + duration, 0.115);
}

// Unity below the knee. A gradual shoulder leaves intersample headroom on sudden combined peaks.
function headroom(ctx: BaseAudioContext, out: AudioNode) {
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = (2 * i / (curve.length - 1) - 1) * 2.5;
    const magnitude = Math.abs(x);
    const shoulder = 0.56 + 0.48 * Math.tanh((magnitude - 0.56) / 0.48);
    curve[i] = magnitude <= 0.56 ? x : Math.sign(x) * shoulder;
  }
  const shaper = ctx.createWaveShaper();
  shaper.curve = curve;
  shaper.oversample = "2x";
  // Asymmetric exhaust pulses can acquire a DC component across the soft knee.
  const pole = Math.exp(-2 * Math.PI * 7 / ctx.sampleRate);
  const rejectDC = ctx.createIIRFilter([pole, -pole], [1, -pole]);
  shaper.connect(rejectDC).connect(out);
  return gain(ctx, 0.40, shaper);
}

export class Buses {
  readonly inputs = {} as Record<SoundBus, GainNode>;
  readonly levels = defaultLevels();
  readonly master: GainNode;
  private activity: Control;
  private cabin: Control;
  private cityImpact: GainNode;
  private cityFoley: GainNode;
  readonly occupiedVehicle: GainNode;
  private cityCue: GainNode;
  private trafficImpact: GainNode;
  constructor(ctx: BaseAudioContext, destination: AudioNode) {
    this.master = gain(ctx, 1, destination);
    const dc = filter(ctx, "highpass", 19, 0.707, headroom(ctx, gain(ctx, 0.81, this.master)));
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -5;
    limiter.knee.value = 3;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.13;
    limiter.connect(dc);
    // The contact bus has its own gentler compression. A hard collision can use
    // the shared ceiling without holding down the quiet glass and bodywork tail.
    const contacts = ctx.createDynamicsCompressor();
    contacts.threshold.value = -7;
    contacts.knee.value = 3;
    contacts.ratio.value = 2.5;
    contacts.attack.value = 0.005;
    contacts.release.value = 0.10;
    contacts.connect(dc);
    // A fixed distance trim leaves the district behind the listener's foreground contacts.
    this.cityImpact = gain(ctx, 1, gain(ctx, 0.48, limiter));
    this.cityFoley = gain(ctx, 1, this.cityImpact);
    this.cityCue = gain(ctx, 1, this.cityFoley);
    const exterior = gain(ctx, 1, this.cityCue);
    this.cabin = new Control(exterior.gain, 0.12);
    const street = gain(ctx, 1, exterior);
    this.activity = new Control(street.gain, 0.13);
    this.trafficImpact = gain(ctx, 1, limiter);
    for (const bus of SOUND_BUSES) {
      const out = bus === "city" ? street : bus === "vehicles" ? this.trafficImpact : bus === "impacts" ? contacts : limiter;
      this.inputs[bus] = gain(ctx, 1, out);
    }
    this.occupiedVehicle = gain(ctx, 1, this.inputs.player);
  }
  set(levels: Readonly<Levels>, at: number) {
    for (const name of Object.keys(levels) as (keyof Levels)[]) {
      const level = levels[name];
      if (level === undefined || !Number.isFinite(level) || !(name in this.levels)) continue;
      const node = name === "master" ? this.master : this.inputs[name];
      this.levels[name] = unit(level);
      node.gain.setTargetAtTime(this.levels[name], at, 0.012);
    }
  }
  duck(bus: SoundBus, at: number) {
    if (bus === "impacts" || bus === "weapons") {
      dip(this.cityImpact, at, 0.17, 0.36);
      dip(this.trafficImpact, at, 0.39, 0.19);
      dip(this.occupiedVehicle, at, 0.36, 0.18);
    }
    if (bus === "feet") dip(this.cityFoley, at, 0.13, 0.40);
    if (bus === "player") {
      dip(this.cityFoley, at, 0.18, 0.35);
      dip(this.occupiedVehicle, at, 0.58, 0.12);
    }
    if (bus === "cues") dip(this.cityCue, at, 0.30, 0.34);
  }
  exteriorLevel(level: number, at: number) { this.cabin.write(level, at); }
  traffic(active: boolean, at: number) {
    this.activity.write(active ? 0.66 : 1, at);
  }
}
