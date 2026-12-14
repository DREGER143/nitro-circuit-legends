// Reusable Web Audio building blocks. All noise is seeded and generated in memory.
export function gain(ctx: BaseAudioContext, value: number, out?: AudioNode) {
  const node = ctx.createGain();
  node.gain.value = value;
  if (out) node.connect(out);
  return node;
}

export function filter(ctx: BaseAudioContext, type: BiquadFilterType, frequency: number, q: number, out: AudioNode) {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  node.connect(out);
  return node;
}

export function noiseBuffer(ctx: BaseAudioContext, seed: number) {
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * 1.73), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let state = seed >>> 0;
  for (let i = 0; i < data.length; i++) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    data[i] = state / 2147483648 - 1;
  }
  return buffer;
}

/** A target remembers its last command so a parked emitter adds no redundant automation. */
export class Control {
  private last = NaN;
  constructor(private param: AudioParam, private lag = 0.024) {}
  write(value: number, at: number) {
    if (value === this.last) return;
    this.param.setTargetAtTime(value, at, this.lag);
    this.last = value;
  }
}

export class Sources {
  readonly sources: AudioScheduledSourceNode[] = [];
  constructor(readonly ctx: BaseAudioContext, readonly noise: AudioBuffer) {}
  oscillator(type: OscillatorType, hz: number, out: AudioNode, at = 0) {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = hz;
    osc.connect(out);
    osc.start(at);
    this.sources.push(osc);
    return osc;
  }
  hiss(out: AudioNode, offset: number) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    source.connect(out);
    source.start(0, offset % this.noise.duration);
    this.sources.push(source);
    return source;
  }
  stop(at: number) {
    for (const source of this.sources) source.stop(at);
  }
}

export class Tone {
  readonly pitch: Control;
  readonly level: Control;
  constructor(pool: Sources, type: OscillatorType, out: AudioNode, lag = 0.024) {
    const amplitude = gain(pool.ctx, 0, out);
    const osc = pool.oscillator(type, 100, amplitude);
    this.pitch = new Control(osc.frequency, lag);
    this.level = new Control(amplitude.gain, lag);
  }
  set(hz: number, volume: number, at: number) {
    this.pitch.write(hz, at);
    this.level.write(volume, at);
  }
}
