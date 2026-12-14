// One-shot layers share one voice, a deterministic variation sequence and a finite, click-free release.
import { filter, gain } from "./nodes";

interface LayerEnvelope {
  start: number;
  hold: number;
  length: number;
  volume: number;
}

export class Burst {
  readonly input: GainNode;
  private colour: BiquadFilterNode;
  readonly sources: AudioScheduledSourceNode[] = [];
  end: number;
  private state: number;
  private layers: LayerEnvelope[] = [];
  constructor(readonly ctx: BaseAudioContext, readonly noise: AudioBuffer, readonly at: number, seed: number, out: AudioNode) {
    // Cage the very top of synthetic contact noise before the master dynamics.
    this.colour = filter(ctx, "lowpass", 5650, 0.68, out);
    this.input = gain(ctx, 1, this.colour);
    this.end = at;
    this.state = seed;
  }
  bandwidth(hz: number) {
    this.colour.frequency.value = hz;
  }
  random() {
    this.state = (Math.imul(1664525, this.state) + 1013904223) >>> 0;
    return this.state / 4294967296;
  }
  private envelope(delay: number, length: number, volume: number, attack: number, sustain = 0) {
    const start = this.at + delay;
    const rise = Math.min(attack, length * 0.4);
    const hold = Math.min(rise + sustain, length * 0.85);
    this.layers.push({ start, hold, length, volume });
    const env = gain(this.ctx, 0, this.input);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(volume, start + rise);
    if (sustain > 0) env.gain.setValueAtTime(volume, start + hold);
    env.gain.exponentialRampToValueAtTime(Math.max(0.000001, volume * 0.003), start + length * 0.94);
    env.gain.linearRampToValueAtTime(0, start + length);
    this.end = Math.max(this.end, start + length);
    return env;
  }
  tone(delay: number, length: number, from: number, to: number, volume: number, type: OscillatorType = "sine", attack = 0.004) {
    if (volume <= 0) return;
    const start = this.at + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + length * 0.8);
    osc.connect(this.envelope(delay, length, volume, attack));
    osc.start(start);
    osc.stop(start + length);
    this.sources.push(osc);
  }
  band(delay: number, length: number, from: number, to: number, q: number, volume: number, attack = 0.005, sustain = 0) {
    if (volume <= 0) return;
    const start = this.at + delay;
    const env = this.envelope(delay, length, volume, attack, sustain);
    const colour = filter(this.ctx, "bandpass", from, q, env);
    colour.frequency.setValueAtTime(from, start);
    colour.frequency.exponentialRampToValueAtTime(to, start + length);
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    source.connect(colour);
    source.start(start, this.random() * this.noise.duration);
    source.stop(start + length);
    this.sources.push(source);
  }
  strength(at: number) {
    // A short attack lookahead admits a fresh transient. A delayed layer can retain its place in a quiet mix.
    let sum = 0;
    let pending = 0;
    for (let i = 0; i < this.layers.length; i++) {
      const e = this.layers[i];
      const age = at - e.start;
      if (age >= e.length) continue;
      if (age < -0.018) {
        pending = Math.max(pending, e.volume * 0.035);
        continue;
      }
      const decay = Math.max(0, age - e.hold) / (e.length * 0.94 - e.hold);
      const level = e.volume * Math.pow(0.003, decay);
      sum += level * level;
    }
    return Math.max(pending, Math.sqrt(sum));
  }
  release(at: number) {
    if (at >= this.end) return;
    this.input.gain.setValueAtTime(1, at);
    this.input.gain.linearRampToValueAtTime(0, at + 0.008);
    for (const source of this.sources) source.stop(Math.min(this.end, at + 0.009));
    this.end = at + 0.009;
  }
}
