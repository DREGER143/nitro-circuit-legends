import { Control, gain } from "../packs/sounds-kit/_shared/nodes";
import type { AudioDeps, CarsFrame } from "../seams/cars";
import { Phrase, RATE, TAU } from "./synthesis";

type Music = NonNullable<AudioDeps["music"]>;
type Style = Music["style"];
const bpm = { arcade: 144, motorsport: 128, hover: 120 };
/** Bars in one loop: four phrases of four bars, A (the theme), B (its answer), A' and B' (both varied). */
export const BARS = 16;
const roots = {
  arcade: [48, 53, 45, 43],       // C, F, Am, G
  motorsport: [40, 40, 36, 38],  // E minor pedal, C, D
  hover: [45, 41, 48, 43],       // Am7, Fmaj7, Cmaj7, G6
};
/** The answer phrase's chords. */
const answers = {
  arcade: [41, 43, 40, 45],       // F, G, Em, Am
  motorsport: [33, 36, 38, 35],  // Am, C, D, B
  hover: [38, 40, 41, 40],       // Dm7, Em7, Fmaj7, E7
};
const cache = new Map<Style, AudioBuffer>();
const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// Short harmonic tables keep the bright pulse and saw below Nyquist at the highest written pitch.
function wave(pulse: boolean) {
  return Float32Array.from({length: 2048}, (_, i) => {
    let sum = 0;
    for (let h = 1; h <= 8; h++)
      sum += Math.sin(TAU * h * i / 2048) * (pulse ? Math.sin(Math.PI * .34 * h) : 1) / h;
    return sum;
  });
}
const pulse = wave(true), saw = wave(false);
function pluck(p: Phrase, at: number, length: number, midi: number, level: number,
               table = saw, attack = .005, decay = 2.1, detune = 1) {
  const step = frequency(midi) * detune * table.length / RATE;
  p.layer(at, length, attack, decay, i => level * table[Math.floor(i * step) % table.length]);
}

// PCM version of sounds-kit/_shared/burst.ts Burst.tone: the pitch reaches its target at
// 80% of the hit, the exponential envelope reaches .003 at 94%, then releases to zero.
// Baking the bursts into the score keeps the live voice count independent of tempo.
function kick(p: Phrase, at: number, soft: boolean) {
  const length = Math.round(RATE * (soft ? .23 : .17));
  const start = Math.round(RATE * at), attack = Math.round(RATE * .004);
  const release = Math.round(.94 * length);
  const decay = .003 ** (1 / (release - attack));
  const from = soft ? 90 : 147, to = soft ? 49 : 47;
  const pitchStep = (to / from) ** (1 / (.8 * length));
  let phase = 0, step = TAU * from / RATE, amplitude = soft ? .26 : .52;
  for (let i = 0; i < length; i++) {
    const envelope = Math.min(1, i / attack, (length - 1 - i) / (length - release));
    p.samples[start + i] += amplitude * envelope * Math.sin(phase);
    phase += step;
    if (i < .8 * length) step *= pitchStep;
    if (i >= attack && i < release) amplitude *= decay;
  }
}
function drums(p: Phrase, style: Style, at: number, beat: number, bar: number, phrase = 0) {
  // The answer phrases end on a fill: a rising snare roll (a sweep for the synth bed) over the last beat.
  if (bar === 3 && phrase % 2 === 1) {
    if (style === "hover") p.air(at + 3 * beat, beat, 600, 5200, .16 + .05 * phrase, .5, .1);
    else for (let k = 0; k < 4; k++) p.air(at + 3 * beat + k * beat / 4, .07, 1900 + 120 * k, 900, .26 + .07 * k, .002, 3);
  }
  for (let n = 0; n < 4; n++) {
    const t = at + n * beat;
    if (style === "motorsport" || n % 2 === 0) kick(p, t, style === "hover");
    if (n % 2 && style !== "hover") {
      p.air(t, .12, 1950, 870, .64, .002, 3);
      if (style === "arcade") {
        p.air(t + .014, .06, 1470, 1150, .48, .002);
        p.air(t + .029, .10, 1820, 970, .40, .003);
      } else p.note(t, .105, 197, 124, .24, .24);
    }
    p.air(t + beat * .5, beat * (bar === 3 && n === 3 ? .47 : .19), 6200, 4100,
      style === "hover" ? .11 : .27, .003, 2.7);
  }
}

const arcadeHook = [[4,7,12,7,4], [4,7,9,7,2], [3,7,12,10,7], [4,2,7,4,2]];
/** The answer: over F, G, Em, Am, climbing then falling back to the theme. */
const arcadeAnswer = [[7,9,12,9,4], [7,11,14,11,7], [3,7,10,12,7], [0,4,7,12,11]];
function arcade(base: Phrase, lift: Phrase, t: number, b: number, bar: number, root: number, phrase: number) {
  const answer = phrase % 2 === 1, late = phrase >= 2;
  const third = (answer ? bar >= 2 : bar === 2) ? 3 : 4;
  // Bass arpeggio; the second time round it jumps octaves.
  const arp = late ? [0, 12, 7, 12, 0, third + 12, 7, 12] : [0, 7, 12, 7, 0, third, 7, 12];
  for (const [n, offset] of arp.entries())
    pluck(base, t + n * b / 2, b * .34, root - 12 + offset, n % 2 ? .19 : .30, pulse);
  const hook = (answer ? arcadeAnswer : arcadeHook)[bar];
  const at = answer ? [0, .5, 1.5, 2, 3] : late ? [0, .75, 1.25, 2.5, 3] : [0, .75, 1.5, 2.5, 3.25];
  for (const [n, pos] of at.entries()) {
    // The varied repeat lifts the theme's peak an octave.
    const note = root + 12 + hook[n] + (late && n === 2 ? 12 : 0);
    pluck(base, t + pos * b, (n === 2 ? .80 : .46) * b, note, .19, pulse, .006, 1.1);
  }
  // The final lap's own phrase: a counter-melody over the theme (long notes) and the answer (syncopated eighths),
  // with sixteenth-note ticks that drive it.
  const counter = answer ? [[.5, 4], [1.5, 7], [2, 11], [3.5, 7]] : [[.5, [7, 4, 9, 7][bar]], [2.5, [12, 9, 12, 11][bar]]];
  for (const [pos, offset] of counter) pluck(lift, t + pos * b, (answer ? .45 : 1.4) * b, root + 24 + offset, .12, pulse, .01, 1.3);
  for (let k = 0; k < 16; k++) if (k % 4) lift.air(t + k * b / 4, .03, 7800, 6000, .05, .001, 3);
}

function motorsport(base: Phrase, lift: Phrase, t: number, b: number, bar: number, root: number, phrase: number) {
  const answer = phrase % 2 === 1, late = phrase >= 2;
  for (let n = 0; n < 8; n++) {
    // Pumping eighths; the varied repeat kicks up an octave on every fourth.
    const midi = root + (n === 7 && bar % 2 ? 7 : 0) + (late && n % 4 === 3 ? 12 : 0);
    pluck(base, t + n * b / 2, .47 * b, midi, n % 2 ? .32 : .40, saw, .008, 2);
  }
  const stabs = answer ? [0, .75, 2, 3.5] : late ? [0, 1.5, 2.75, 3.75] : [0, 1.5, 2.75];
  for (const pos of stabs) {
    // A slightly loose pick across root, fifth and octave.
    for (const [string, interval] of [0, 7, 12].entries())
      pluck(base, t + pos * b + .007 * string, .51 * b, root + 12 + interval, .105);
  }
  // The final lap's lead: the theme's climb, then an answer that reaches higher.
  const lead = answer ? [12, 14, 15, bar === 3 ? 18 : 19] : [7, 12, bar < 2 ? 15 : 16, 14];
  for (const [n, offset] of lead.entries())
    pluck(lift, t + (n + .5) * b, .48 * b, root + 12 + offset, .20);
}

const hoverChords = {
  A: [[0, 3, 7, 10], [0, 4, 7, 11], [0, 4, 7, 11], [0, 4, 7, 9]],
  B: [[0, 3, 7, 10], [0, 3, 7, 10], [0, 4, 7, 11], [0, 4, 7, 10]],
};
function hover(base: Phrase, lift: Phrase, t: number, b: number, bar: number, root: number, phrase: number) {
  const answer = phrase % 2 === 1, late = phrase >= 2;
  const chord = (answer ? hoverChords.B : hoverChords.A)[bar];
  for (const interval of chord)
    pluck(base, t, 4 * b, root + interval, .075, saw, .20, .46, 1.001);
  const arp = answer ? [3, 2, 0, 1, 3, 1, 2, 0] : [0, 2, 1, 3, 2, 1, 3, 2];
  for (const [n, degree] of arp.entries()) {
    // The varied repeat climbs an octave in its second half.
    const note = root + 12 + chord[degree] + (late && bar >= 2 ? 12 : 0), onset = t + n * .5 * b;
    pluck(base, onset, .76 * b, note, .14, saw, .025, 1.5);
  }
  // The final lap's phrase: a slow bell line over the arpeggio, long tones on the theme, quarter notes on the answer.
  const bells = answer ? [[.5, 2], [1.5, 3], [2.5, 1], [3.5, 0]] : [[.5, 3], [2.5, 2]];
  for (const [pos, degree] of bells) pluck(lift, t + pos * b, (answer ? .9 : 1.8) * b, root + 24 + chord[degree], .10, saw, .03, 1.1, .998);
  base.air(t + 2 * b, 2 * b, 340, bar === 3 ? 3500 : 1800, .17, .48, .1);
}

const arrange = { arcade, motorsport, hover };
export function score(ctx: BaseAudioContext, style: Style) {
  const saved = cache.get(style);
  if (saved) return saved;
  const beat = 60 / bpm[style], seconds = 4 * BARS * beat;
  const base = new Phrase(seconds), lift = new Phrase(seconds);
  for (let index = 0; index < BARS; index++) {
    const phrase = index >> 2, bar = index & 3;
    const root = (phrase % 2 ? answers : roots)[style][bar];
    const t = 4 * index * beat;
    drums(base, style, t, beat, bar, phrase);
    arrange[style](base, lift, t, beat, bar, root, phrase);
  }
  // Channels carry stems, so a single looping source keeps them sample-locked across pause and resume.
  const buffer = ctx.createBuffer(2, base.samples.length, RATE);
  const rhythm = buffer.getChannelData(0), accent = buffer.getChannelData(1);
  // Set the loudest 400 ms of the lifted score to -18 dBFS RMS at the cue bus input.
  const window = .4 * RATE;
  let power = 0, max = 0;
  for (let i = 0; i < rhythm.length; i++) {
    const sample = base.samples[i] * 1.12 + lift.samples[i];
    power += sample * sample;
    if (i >= window) {
      const old = base.samples[i - window] * 1.12 + lift.samples[i - window];
      power -= old * old;
    }
    max = Math.max(power, max);
  }
  const scale = 10 ** (-18 / 20) / Math.sqrt(max / window);
  for (let i = 0; i < rhythm.length; i++) {
    rhythm[i] = scale * base.samples[i];
    accent[i] = scale * lift.samples[i];
  }
  cache.set(style, buffer);
  return buffer;
}

type Playback = { source: AudioBufferSourceNode; envelope: GainNode };
function close(voice: Playback) {
  voice.source.onended = null;
  voice.source.stop();
  voice.source.disconnect();
  voice.envelope.disconnect();
}

export class RaceMusic {
  private settings: Music;
  private buffer?: AudioBuffer;
  private playing?: Playback;
  private retiring?: Playback;
  private readonly split: ChannelSplitterNode;
  private readonly rhythm: GainNode;
  private readonly accent: GainNode;
  private readonly level: GainNode;
  private readonly lift: Control;
  private readonly backing: Control;
  private readonly duck: Control;
  private origin = 0;
  private updated = false;
  private paused = false;
  private finalLap = false;
  /** Context time until which the music steps back for a local knockout warning or knockout. */
  private dipUntil = 0;

  constructor(private ctx: BaseAudioContext, output: AudioNode, settings: Music = {style: "arcade", on: true}) {
    this.settings = {...settings};
    if (settings.on) this.buffer = score(ctx, settings.style);
    this.level = gain(ctx, 1, output);
    this.rhythm = gain(ctx, 1, this.level);
    this.accent = gain(ctx, 0, this.level);
    this.split = ctx.createChannelSplitter(2);
    this.split.connect(this.rhythm, 0);
    this.split.connect(this.accent, 1);
    this.backing = new Control(this.rhythm.gain, .08);
    this.lift = new Control(this.accent.gain, .08);
    this.duck = new Control(this.level.gain, .045);
  }

  private start(at: number, offset: number) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffer!;
    source.loop = true;
    const envelope = gain(this.ctx, 0, this.split);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(1, at + .006);
    source.connect(envelope);
    source.start(at, offset);
    this.playing = {source, envelope};
  }

  private release() {
    const old = this.playing;
    if (!old) return;
    if (this.retiring) close(this.retiring);
    const now = this.ctx.currentTime;
    old.envelope.gain.cancelAndHoldAtTime(now);
    old.envelope.gain.linearRampToValueAtTime(0, now + .008);
    old.source.onended = () => {
      old.source.disconnect();
      old.envelope.disconnect();
      if (this.retiring === old) this.retiring = undefined;
    };
    this.retiring = old;
    this.playing = undefined;
    old.source.stop(now + .008);
  }

  set(settings: Music) {
    if (settings.on === this.settings.on && settings.style === this.settings.style) return;
    this.release();
    this.settings = {...settings};
    if (!settings.on) return;
    this.buffer = score(this.ctx, settings.style);
    this.origin = this.ctx.currentTime;
    if (this.updated && !this.paused) this.start(this.origin, 0);
  }

  update(frame: CarsFrame) {
    if (frame.phase === "countdown" || frame.phase === "lobby") this.finalLap = false;
    else if (!this.finalLap && frame.events.some(e => e.type === "finalLap")) this.finalLap = true;
    const now = this.ctx.currentTime;
    // Knockout laps: a local player's warning or knockout steps the music back for a moment; once knocked out, it
    // stays down like the results.
    let out = false;
    for (let i = 0; i < frame.events.length; i++) {
      const e = frame.events[i];
      if ((e.type === "lastWarning" || e.type === "eliminated") && frame.local.includes(e.seat)) this.dipUntil = now + (e.type === "eliminated" ? 1.4 : .8);
    }
    for (let i = 0; i < frame.racers.length; i++) if (frame.racers[i].out && frame.local.includes(frame.racers[i].seat)) out = true;
    const results = frame.phase === "finished" || frame.phase === "podium" || (out && frame.local.length === 1);
    const dip = now < this.dipUntil ? 10 ** (-5 / 20) : 1;
    const level = (frame.phase === "countdown" ? 10 ** (-10 / 20) : results ? 10 ** (-8 / 20) : 1) * dip;
    if (!this.updated) this.level.gain.value = level;
    this.duck.write(level, now);
    this.backing.write(this.finalLap ? 1.12 : 1, now);
    this.lift.write(this.finalLap ? 1 : 0, now);
    this.begin();
  }

  /** Starts the bed now if the race's frames have begun (a score built mid-race starts at once, like a switch). */
  begin() {
    if (this.updated) return;
    this.updated = true;
    this.origin = this.ctx.currentTime;
    if (this.settings.on && !this.paused) this.start(this.origin, 0);
  }

  mute(paused: boolean) {
    if (this.paused === paused) return;
    this.paused = paused;
    if (!this.updated || !this.settings.on) return;
    const now = this.ctx.currentTime;
    if (paused) {
      this.release();
    } else {
      const bar = this.buffer!.duration / BARS;
      const bars = Math.ceil((now - this.origin) / bar);
      this.start(this.origin + bars * bar, (bars % BARS) * bar);
    }
  }

  dispose() {
    if (this.playing) close(this.playing);
    if (this.retiring) close(this.retiring);
    this.playing = this.retiring = undefined;
    this.split.disconnect();
    this.rhythm.disconnect();
    this.accent.disconnect();
    this.level.disconnect();
  }
}
