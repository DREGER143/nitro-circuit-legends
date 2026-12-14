// Mono layers are mixed once at load. Each strike, including its delayed debris or notes,
// costs one buffer source in the race. Everything here is generated from oscillators and noise.
export const RATE = 24000;
export const TAU = 2 * Math.PI;
export const unit = (x: number) => Math.max(0, Math.min(1, x));

export class Phrase {
  readonly samples: Float32Array;
  private seed = 17947;
  constructor(seconds: number) {
    this.samples = new Float32Array(Math.ceil(seconds * RATE));
  }

  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  // Exponential pitch sweep; attack and tail meet zero even on the shortest percussion.
  note(at: number, length: number, from: number, to: number, level: number,
       edge = 0, attack = .006, decay = 3.2) {
    const step = Math.pow(to / from, 1 / (RATE * length));
    let increment = TAU * from / RATE, phase = 0;
    this.layer(at, length, attack, decay, () => {
      const fundamental = Math.sin(phase);
      const voice = fundamental + edge * (.58 * Math.sin(2 * phase) + .33 * Math.sin(3 * phase) + .2 * Math.sin(4 * phase));
      phase += increment;
      increment *= step;
      return level * voice;
    });
  }

  // Two cascaded one-poles bound the noise above and below a moving centre frequency.
  air(at: number, length: number, from: number, to: number, level: number, attack = .012, decay = 2) {
    let upper = 0, lower = 0;
    let coefficient = from, a = 0, b = 0;
    const step = Math.pow(to / from, 16 / (RATE * length));
    this.layer(at, length, attack, decay, i => {
      if (!(i % 16)) {
        a = 1 - Math.exp(-TAU * Math.min(9500, coefficient * 1.7) / RATE);
        b = 1 - Math.exp(-TAU * coefficient * .58 / RATE);
        coefficient *= step;
      }
      const white = 2 * this.random() - 1;
      upper += a * (white - upper);
      lower += b * (white - lower);
      return (upper - lower) * level;
    });
  }

  layer(at: number, length: number, attack: number, decay: number, sample: (i: number) => number) {
    const start = Math.round(at * RATE);
    const count = Math.min(this.samples.length - start, Math.round(length * RATE));
    const rise = Math.max(1, Math.min(count / 2, RATE * attack));
    const tail = Math.max(1, Math.min(count / 3, RATE * .06));
    const fall = Math.exp(-decay / Math.max(1, count - rise));
    let envelope = 1;
    for (let i = 0; i < count; i++) {
      if (i >= rise) envelope *= fall;
      this.samples[start + i] += sample(i) * envelope * Math.min(1, i / rise, (count - i - 1) / tail);
    }
  }
}

// AudioBuffers contain no context-owned nodes. Offline probes and successive races reuse the same palette.
const palette = new Map<string, AudioBuffer>();
export function sound(ctx: BaseAudioContext, name: string, seconds: number, paint: (phrase: Phrase) => void) {
  let buffer = palette.get(name);
  if (!buffer) {
    const phrase = new Phrase(seconds);
    paint(phrase);
    buffer = ctx.createBuffer(1, phrase.samples.length, RATE);
    buffer.getChannelData(0).set(phrase.samples);
    palette.set(name, buffer);
  }
  return buffer;
}

export function audience(p: Phrase, length: number, cheers: number, density: number) {
  // Scattered double handclaps, with different palms and a short diffuse return.
  for (let t = .015; t < length - .08; t += (.45 + p.random()) / density) {
    const pitch = 670 + p.random() * 900;
    const gain = .18 + p.random() * .38;
    p.air(t, .035, pitch * 1.8, pitch, gain, .002, 4);
    p.air(t + .019, .061, pitch, pitch * .8, gain * .64, .003, 4);
  }
  for (let i = 0; i < cheers; i++) {
    const at = p.random() * length * .47;
    const pitch = 165 + p.random() * 200;
    const duration = (.29 + p.random() * .38) * length * .56;
    p.note(at, duration * .48, pitch * .83, pitch * 1.12, .08, .85, duration * .2, .3);
    p.note(at + duration * .40, duration * .6, pitch * 1.12, pitch * .92, .073, .72, .04, 1.2);
  }
}
