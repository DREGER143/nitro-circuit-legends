// The same graph handles live audio and sample-clocked offline commands. Frame updates reuse fixed storage.
import { Buses, busCounts, type Levels } from "./buses";
import { CityBed } from "./bed";
import { Burst } from "./burst";
import { distanceGain, stereoPan } from "./engine";
import { eventBus, soundEvent } from "./events";
import { Control, gain, noiseBuffer, Sources } from "./nodes";
import { selectVoices } from "./selection";
import { VehicleEmitter } from "./vehicle";
import { gateRelease, Voice } from "./voice";
import { SOUND_BUSES, VEHICLE_HEARING, VOICE_CEILING } from "./types";
import type { CitySoundState, ListenerSound, SoundBus, SoundEvent, SoundFrame, Vec3, VehicleRecord, VehicleSound } from "./types";

export type Solo = "events" | "city" | "background" | "vehicles";
export type Device = keyof typeof VOICE_CEILING;
const origin: ListenerSound = { position: [0, 0, 0], inside: "foot", yaw: 0 };

class Shot extends Voice {
  readonly burst: Burst;
  menu = false;
  private pan: Control;
  private level: Control;
  constructor(pool: Sources, bus: SoundBus, out: AudioNode, at: number, seed: number, listener: ListenerSound, private position?: Vec3) {
    const panner = pool.ctx.createStereoPanner();
    panner.connect(out);
    const volume = gain(pool.ctx, 1, panner);
    super(pool.ctx, bus, volume);
    if (position) {
      const dx = position[0] - listener.position[0];
      const dy = position[1] - listener.position[1];
      const dz = position[2] - listener.position[2];
      this.distance = Math.hypot(dx, dy, dz);
      panner.pan.value = stereoPan(dx, dz, listener.yaw);
      volume.gain.value = distanceGain(this.distance);
    }
    this.pan = new Control(panner.pan);
    this.level = new Control(volume.gain);
    this.burst = new Burst(pool.ctx, pool.noise, at, seed, this.input);
  }
  locate(listener: ListenerSound, at: number) {
    if (!this.position) return;
    const dx = this.position[0] - listener.position[0];
    const dy = this.position[1] - listener.position[1];
    const dz = this.position[2] - listener.position[2];
    this.distance = Math.hypot(dx, dy, dz);
    this.pan.write(stereoPan(dx, dz, listener.yaw), at);
    this.level.write(distanceGain(this.distance), at);
  }
}

export class Mixer {
  readonly buses: Buses;
  readonly pool: Sources;
  readonly stats = { voices: 0, perBus: busCounts() };
  private bed: CityBed;
  private listener = origin;
  private frameState: SoundFrame | null = null;
  private openCabin: number | null = null;
  private cars: VehicleEmitter[];
  private wanted: (VehicleSound | null)[];
  private voices: (Voice | null)[];
  private firstShot: number;
  private seed: number;
  private ceiling: number;
  private paused = false;
  private lastTick = -Infinity;
  private admitAfter = 0;
  private silentEvents?: GainNode;
  private records: Map<string, VehicleRecord>;
  constructor(readonly ctx: BaseAudioContext, destination: AudioNode, records: readonly VehicleRecord[], device: Device, seed: number, solo?: Solo) {
    this.records = new Map(records.map(r => [r.variant.id, r]));
    this.seed = seed >>> 0;
    this.ceiling = VOICE_CEILING[device];
    this.pool = new Sources(ctx, noiseBuffer(ctx, seed));
    this.buses = new Buses(ctx, destination);
    // Diagnostic solos disconnect only the audio route. Admission, sidechains, RNG and cabin events still run.
    const sink = solo ? ctx.createGain() : undefined;
    if (solo && solo !== "events") this.silentEvents = sink;
    this.bed = new CityBed(this.pool, solo === "events" || solo === "vehicles" ? sink! : this.buses.inputs.city);
    this.cars = Array.from({ length: 1 + VEHICLE_HEARING.count[device] }, (_, i) => {
      const bus = i === 0 ? "player" : "vehicles";
      const out = i === 0 ? this.buses.occupiedVehicle : this.buses.inputs.vehicles;
      return new VehicleEmitter(this.pool, solo === "city" || solo === "events" ? sink! : out, bus, i);
    });
    this.wanted = Array(this.cars.length).fill(null);
    this.voices = [...this.bed.voices, ...this.cars.flatMap(c => c.voices)];
    this.firstShot = this.voices.length;
    // One spare lets a newcomer compete against a completely occupied voice budget.
    for (let i = 0; i <= this.ceiling; i++) this.voices.push(null);
  }
  frame(state: SoundFrame, at: number) {
    this.frameState = state;
    this.listener = state.listener;
    if (this.paused) return;
    this.wanted.fill(null);
    let near = 1;
    for (let i = 0; i < state.vehicles.length; i++) {
      const v = state.vehicles[i];
      if (!this.records.has(v.variant)) continue;
      if (v.id === state.listener.inside) {
        this.wanted[0] = v;
      } else if (near < this.wanted.length && this.inRange(v.position) && (v.running || v.horn || v.siren || v.handbrake || Math.abs(v.speed) > 0.02)) {
        this.wanted[near++] = v;
      }
    }
    const own = this.wanted[0];
    const vehicleClass = own && this.records.get(own.variant)?.variant.class;
    const enclosed = vehicleClass && vehicleClass !== "scooter" && vehicleClass !== "motorbike" && vehicleClass !== "bicycle";
    const cabinLevel = this.openCabin === own?.id ? 0.72 : 0.48;
    this.buses.exteriorLevel(enclosed ? cabinLevel : 1, at);
    this.assignCars(state.time, at);
    this.advanceBed(at);
    for (let i = this.firstShot; i < this.voices.length; i++) {
      const shot = this.voices[i] as Shot | null;
      if (shot && shot.end > at) shot.locate(this.listener, at);
    }
    this.balance(at);
  }
  private inRange(p: Vec3) {
    const l = this.listener.position;
    return (p[0] - l[0]) ** 2 + (p[1] - l[1]) ** 2 + (p[2] - l[2]) ** 2 < VEHICLE_HEARING.radius ** 2;
  }
  private updateCar(slot: VehicleEmitter, v: VehicleSound, time: number, at: number) {
    // assignCars updates the occupied slot first. Keep approaching engines below a held driver warning.
    const underDriverHorn = slot !== this.cars[0] && this.cars[0].horn.strength > 0;
    slot.update(v, this.records.get(v.variant)!, this.listener, time, at, this.openCabin === v.id, underDriverHorn);
  }
  private assignCars(time: number, at: number) {
    const own = this.wanted[0];
    if (own) this.updateCar(this.cars[0], own, time, at);
    else this.cars[0].clear();
    // Match existing IDs before reusing a slot so changing the distance order preserves phase and gearing.
    for (let i = 1; i < this.cars.length; i++) {
      const slot = this.cars[i];
      slot.seen = false;
      for (let j = 1; j < this.wanted.length; j++) {
        const v = this.wanted[j];
        if (!v || v.id !== slot.id) continue;
        this.updateCar(slot, v, time, at);
        this.wanted[j] = null;
        break;
      }
    }
    let next = 1;
    for (let i = 1; i < this.cars.length; i++) {
      const slot = this.cars[i];
      if (slot.seen) continue;
      while (next < this.wanted.length && !this.wanted[next]) next++;
      const v = this.wanted[next++];
      if (v) this.updateCar(slot, v, time, at);
      else slot.clear();
    }
  }
  balance(at: number) {
    for (let i = this.firstShot; i < this.voices.length; i++) {
      const shot = this.voices[i] as Shot | null;
      if (shot) shot.strength = this.paused && !shot.menu ? 0 : shot.burst.strength(at);
    }
    selectVoices(this.voices, this.buses.levels.master === 0 ? 0 : this.ceiling, this.buses.levels, at, this.paused ? this.firstShot : 0);
    // A replacement waits for the outgoing gate to reach zero, even when several events share a timestamp.
    for (let i = 0; i < this.voices.length; i++) {
      const v = this.voices[i];
      if (v && v.open && !v.selected) this.admitAfter = at + gateRelease;
    }
    const perBus = this.stats.perBus;
    for (let i = 0; i < SOUND_BUSES.length; i++) perBus[SOUND_BUSES[i]] = 0;
    let total = 0;
    for (let i = 0; i < this.voices.length; i++) {
      const voice = this.voices[i];
      if (!voice) continue;
      voice.applyGate(at, this.admitAfter);
      if (voice.selected) {
        perBus[voice.bus]++;
        total++;
      } else if (i >= this.firstShot) {
        (voice as Shot).burst.release(at);
        this.voices[i] = null;
      }
    }
    this.stats.voices = total;
    this.buses.traffic(perBus.vehicles > 0, at);
  }
  private doorState(e: Extract<SoundEvent, { kind: "door" }>) {
    // Door events carry a variant and a world point. Match a nearby body; an adjacent car cannot open our cabin.
    const frame = this.frameState;
    if (!frame) return;
    let nearest = 3.5;
    let id: number | null = null;
    for (let i = 0; i < frame.vehicles.length; i++) {
      const v = frame.vehicles[i];
      if (v.variant !== e.variant) continue;
      const p = e.position;
      const d = Math.hypot(v.position[0] - p[0], v.position[1] - p[1], v.position[2] - p[2]);
      if (d >= nearest) continue;
      nearest = d;
      id = v.id;
    }
    if (id === null) return;
    if (e.open && (this.listener.inside === "foot" || this.listener.inside === id)) this.openCabin = id;
    if (!e.open && this.openCabin === id) this.openCabin = null;
  }
  play(e: SoundEvent, at: number) {
    if (e.kind === "door") this.doorState(e);
    if ((this.paused && e.kind !== "ui") || this.buses.levels.master === 0) return;
    if ("position" in e && !this.inRange(e.position)) return;
    const bus = eventBus(e);
    if (this.buses.levels[bus] === 0) return;
    this.balance(at);
    let slot = this.firstShot;
    while (this.voices[slot]) slot++;
    this.seed = (this.seed + 0x9e3779b9) >>> 0;
    const mixed = Math.imul(this.seed ^ (this.seed >>> 16), 0x21f0aaad);
    const eventSeed = Math.imul(mixed ^ (mixed >>> 15), 0x735a2d97);
    const shot = new Shot(this.pool, bus, this.silentEvents ?? this.buses.inputs[bus], at, eventSeed ^ (eventSeed >>> 15), this.listener, "position" in e ? e.position : undefined);
    shot.menu = e.kind === "ui";
    soundEvent(shot.burst, e, this.records);
    shot.end = shot.burst.end;
    if (shot.end <= at) return;
    this.voices[slot] = shot;
    this.balance(at);
    if (shot.selected) this.buses.duck(bus, at);
  }
  private advanceBed(at: number) {
    if (at - this.lastTick < 1 / 45) return;
    this.bed.tick(at);
    this.lastTick = at;
  }
  tick(at: number) {
    if (at - this.lastTick < 1 / 45) return;
    if (!this.paused) this.advanceBed(at);
    this.balance(at);
  }
  setCity(city: CitySoundState, at: number) {
    this.bed.set(city, at);
    this.balance(at);
  }
  setLevels(levels: Readonly<Levels>, at: number) {
    this.buses.set(levels, at);
    this.balance(at);
  }
  setPaused(value: boolean, at: number) {
    this.paused = value;
    if (value) for (let i = 0; i < this.cars.length; i++) this.cars[i].clear();
    this.balance(at);
  }
  dispose(at: number) {
    this.setPaused(true, at);
    this.pool.stop(at);
    this.buses.master.disconnect();
  }
}
