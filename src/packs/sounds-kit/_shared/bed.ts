// The distant street floor, local movement and civic accent have separate gates on the city bus.
import { Control, filter, gain, Sources } from "./nodes";
import { StreetAccent, StreetMovement } from "./district";
import { Voice } from "./voice";
import type { CitySoundState } from "./types";
import { unit } from "./engine";

const floorHz: Record<CitySoundState["place"], number> = {
  avenue: 680, lane: 530, crossing: 775, square: 620, market: 545, waterfront: 890, park: 380,
};

export class CityBed {
  readonly voices: readonly Voice[];
  private floor: Voice;
  private movement: StreetMovement;
  private accent: StreetAccent;
  private state: CitySoundState | null = null;
  private entered = 0;
  private level: Control;
  private colour: Control;
  constructor(pool: Sources, out: AudioNode) {
    this.floor = new Voice(pool.ctx, "city", gain(pool.ctx, 0.28, out));
    this.movement = new StreetMovement(pool, out);
    this.accent = new StreetAccent(pool, out);
    this.voices = [this.floor, this.movement.voice, this.accent.voice];
    const amplitude = gain(pool.ctx, 0, this.floor.input);
    const low = filter(pool.ctx, "lowpass", 650, 0.8, amplitude);
    const high = filter(pool.ctx, "highpass", 72, 0.65, low);
    pool.hiss(high, 0.71);
    const motion = gain(pool.ctx, 0.20);
    motion.connect(amplitude.gain);
    pool.oscillator("sine", 0.13, motion);
    this.level = new Control(amplitude.gain, 0.22);
    this.colour = new Control(low.frequency, 0.24);
  }
  set(city: CitySoundState, at: number) {
    if (city.style !== this.state?.style) this.entered = at;
    this.state = city;
    const bustle = unit(city.bustle);
    const daylight = city.time === "night" ? 0.58 : city.time === "dusk" ? 0.80 : 1;
    this.floor.strength = 0.042 * daylight * (0.4 + bustle * 0.6);
    this.level.write((0.28 + bustle * 0.49) * daylight, at);
    this.colour.write(floorHz[city.place] + bustle * 220 + (city.weather ?? 0) * 480, at);
    this.tick(at);
  }
  tick(at: number) {
    if (!this.state) return;
    const t = Math.max(0, at - this.entered);
    this.movement.update(this.state, t, at);
    this.accent.update(this.state, t, at);
  }
}
