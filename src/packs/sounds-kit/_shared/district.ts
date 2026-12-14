// Pooled traffic, wheels and mechanical street signals for four original districts.
import { unit } from "./engine";
import { Control, filter, gain, Sources, Tone } from "./nodes";
import { Voice } from "./voice";
import type { CitySoundState } from "./types";

const turn = 2 * Math.PI;
const pulse = (t: number, duration: number) => t < 0 || t > duration ? 0 : Math.sin(Math.PI * t / duration) ** 1.8;

export class StreetMovement {
  readonly voice: Voice;
  private rumble: Tone;
  private tyres: Control;
  private colour: Control;
  private pan: Control;
  private wheels: Control;
  private canopy: Control;
  constructor(pool: Sources, out: AudioNode) {
    this.voice = new Voice(pool.ctx, "city", out);
    const panner = pool.ctx.createStereoPanner();
    panner.connect(this.voice.input);
    this.pan = new Control(panner.pan, 0.08);
    const wash = gain(pool.ctx, 0, panner);
    const rubber = filter(pool.ctx, "bandpass", 750, 0.78, wash);
    pool.hiss(rubber, 0.31);
    this.colour = new Control(rubber.frequency, 0.08);
    this.tyres = new Control(wash.gain, 0.08);
    this.rumble = new Tone(pool, "triangle", panner);
    const alley = gain(pool.ctx, 1, this.voice.input);
    const reflection = pool.ctx.createDelay(0.12);
    reflection.delayTime.value = 0.069;
    const reflected = gain(pool.ctx, 0, this.voice.input);
    alley.connect(reflection).connect(filter(pool.ctx, "lowpass", 1780, 0.66, reflected));
    this.canopy = new Control(reflected.gain, 0.20);
    const wheels = gain(pool.ctx, 0, alley);
    pool.hiss(filter(pool.ctx, "bandpass", 930, 0.77, wheels), 1.28);
    this.wheels = new Control(wheels.gain, 0.017);
  }
  update(city: CitySoundState, t: number, at: number) {
    const night = city.time === "night";
    const market = city.place === "market";
    const crossing = city.place === "crossing";
    const avenue = city.place === "avenue";
    const density = 0.22 + 0.78 * unit(city.bustle);
    const near = city.place === "park" ? 0.38 : city.place === "market" || city.place === "lane" ? 1.15 : 1;
    const cycle = t / (night ? 13.8 : 8.3) + 0.11 + 0.033 * Math.sin(t * 0.34);
    const pass = Math.sin(Math.PI * (cycle % 1)) ** 6;
    const wet = 1 + unit(city.weather ?? 0) * 0.55;
    const traffic = (avenue ? 0.46 : crossing ? 0.15 : 0.041) * (night ? 0.61 : 1) * density;
    this.pan.write(Math.sin(turn * (cycle - 0.50)) * 0.85, at);
    const tread = city.style === "tokyo" ? 1.23 : city.style === "european" ? 0.87 : city.style === "middle-east" ? 0.76 : 1;
    this.colour.write((345 + pass * 1190 * wet) * tread, at);
    this.tyres.write(traffic * pass * wet, at);
    this.rumble.set(75 + 6 * Math.cos(turn * cycle) + 5 * pass, traffic * pass * 0.36, at);
    // Cart wheels on flagstones and the short, uneven scrub of rubber casters in the market.
    const wheelPass = t % (night ? 16.9 : 8.6);
    const wheelRate = market ? 4.9 : city.style === "european" ? 7.7 : 6.1;
    const seams = (0.5 + 0.5 * Math.sin(turn * wheelRate * t + 0.34 * Math.sin(t * 3.1))) ** 3;
    const wheels = (market ? 0.32 : crossing ? 0.07 : avenue ? 0.01 : 0.39)
      * pulse(wheelPass, market ? 3.1 : 4.4) * (0.22 + 0.78 * seams) * (night ? 0.53 : 1);
    this.wheels.write(wheels * density * near, at);
    this.canopy.write(market ? 0.69 : 0.08, at);
    this.voice.strength = (traffic * pass + wheels * near * density) * 0.2;
  }
}

export class StreetAccent {
  readonly voice: Voice;
  private first: Tone;
  private second: Tone;
  private metal: Control;
  private pan: Control;
  constructor(pool: Sources, out: AudioNode) {
    this.voice = new Voice(pool.ctx, "city", out);
    const ear = pool.ctx.createStereoPanner();
    ear.connect(this.voice.input);
    this.pan = new Control(ear.pan, 0.075);
    const body = filter(pool.ctx, "lowpass", 2980, 0.6, ear);
    this.first = new Tone(pool, "triangle", body, 0.009);
    this.second = new Tone(pool, "sine", body, 0.008);
    const tap = gain(pool.ctx, 0, ear);
    pool.hiss(filter(pool.ctx, "bandpass", 2320, 1.7, tap), 0.82);
    this.metal = new Control(tap.gain, 0.010);
  }
  update(city: CitySoundState, t: number, at: number) {
    const night = city.time === "night";
    const near = city.place === "park" ? 0.30 : 1;
    const strength = (0.45 + 0.55 * unit(city.bustle)) * near;
    let f1 = 400;
    let f2 = 800;
    let a = 0;
    let b = 0;
    let tap = 0;
    let side = 0;
    // Move the local detail with its source. Wide roads carry distant traffic, a crossing its signal,
    // a market its carts, and a square its wheels. The rest of the district hears a distant wash.
    const place = city.place;
    switch (place) {
      case "avenue": {
        const pass = t % ((night ? 36 : 28) + (city.style === "american" ? 0 : 4)) - (night ? 5.3 : 3.7);
        const shape = pulse(pass, night ? 6.4 : 7.8);
        f1 = (790 - 221 * Math.cos(pass * 2.8)) * (1 - 0.035 * Math.tanh(pass - 3.4));
        f2 = f1 * 2;
        a = 0.063 * shape;
        b = a * 0.18;
        side = 0.65 * Math.tanh(pass - 3.6);
        break;
      }
      case "crossing": {
        const signal = t % (night ? 17.4 : 12.8);
        const beat = signal % (night ? 1.13 : 0.91);
        const active = signal > 0.70 && signal < (night ? 5.4 : 7.4);
        const reply = beat > 0.19;
        const u = reply ? beat - 0.19 : beat;
        a = active ? (night ? 0.081 : 0.124) * pulse(u, reply ? 0.17 : 0.13) : 0;
        f1 = (city.style === "tokyo" ? 1 : 0.73) * (reply ? 1760 : 2310) * (1 - 0.37 * unit(u / 0.16));
        f2 = f1 * 1.51;
        b = a * 0.13;
        side = reply ? 0.32 : -0.44;
        break;
      }
      case "square": {
        // Two axles cross the expansion joint as the trolley rolls into the square.
        const pass = t % (night ? 21 : 12) - 1.68;
        const axle = pass < 0.21 ? pass : pass - 0.21;
        tap = 0.56 * pulse(axle, 0.088);
        side = Math.sin(t * 0.86) * 0.55;
        break;
      }
      case "market": {
        // A plastic produce crate scuffs across a counter, then seats with a dry knock.
        const cycle = t % ((night ? 12.8 : 6.7) + (city.style === "middle-east" ? 0 : 1.3)) - 2.39;
        tap = 0.22 * pulse(cycle, 0.29) + 0.49 * pulse(cycle - 0.34, 0.074);
        f1 = 151;
        a = 0.10 * pulse(cycle - 0.34, 0.072);
        side = 0.45;
        break;
      }
    }
    this.pan.write(side, at);
    this.first.set(f1, a * strength, at);
    this.second.set(f2, b * strength, at);
    this.metal.write(tap * strength, at);
    this.voice.strength = (a + b + tap * 0.25) * strength;
  }
}
