/*!
MIT License

Copyright (c) 2026 PlayDrop

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
// The page owns activation, suspend, mute, output and capture. Its registered level gates the pooled city graph.
import { getPageAudio, type AudioLevel, type PageAudio } from "../../kit/audio-lifecycle.mjs";
import { defaultLevels, busCounts, type Levels } from "./_shared/buses";
import { Mixer, type Device } from "./_shared/mixer";
import { selectedGear, unit, voicing } from "./_shared/engine";
import type { CitySound, CitySoundState, SoundEvent, SoundFrame, VehicleRecord } from "./_shared/types";

export type { CitySound, SoundRender, VehicleRecord } from "./_shared/types";
export { createSoundRender } from "./_shared/render";
const owner = Symbol.for("playdrop.city.sound.v1");
type CityPage = Window & { [owner]?: CitySound };
const idle = { voices: 0, perBus: busCounts() };

class LiveCity implements CitySound {
  private life: PageAudio;
  private scope: AudioLevel;
  private ctx: AudioContext | null = null;
  private mixer: Mixer | null = null;
  private paused = false;
  private city: CitySoundState | null = null;
  private stop: (() => void) | null = null;
  private timer = 0;
  private levels = defaultLevels();

  constructor(private records: readonly VehicleRecord[], private page: CityPage, private device: Device) {
    this.life = getPageAudio(page);
    this.scope = this.life.level();
    this.scope.own(() => {
      this.retire();
      delete this.page[owner];
    });
    for (const type of ["pointerdown", "pointerup", "touchend", "keydown", "click", "pageshow"]) {
      this.scope.listen(page, type, this.activate, { capture: true, passive: true });
    }
    this.scope.listen(page.document, "visibilitychange", this.reconcile);
    this.activate();
  }
  private retire() {
    if (this.timer) {
      this.page.clearInterval(this.timer);
      this.timer = 0;
    }
    if (this.mixer && this.ctx) this.mixer.dispose(this.ctx.currentTime);
    this.mixer = null;
    this.stop?.();
    this.stop = null;
  }
  private activate = () => {
    const audio = this.life.context;
    if (!audio) return;
    if (this.ctx !== audio) {
      this.ctx = audio;
      this.scope.listen(audio, "statechange", this.reconcile);
    }
    if (this.mixer || audio.state !== "running") return;
    this.stop = this.scope.play((context, mix, voice) => {
      const output = voice.node(context.createGain());
      output.connect(mix);
      const graph = new Mixer(context, output, this.records, this.device, 1);
      this.mixer = graph;
      // Keep the ambience advancing while a stationary host sends no movement frames.
      this.timer = this.page.setInterval(() => graph.tick(context.currentTime), 1000 / 30);
      const keeper = voice.source(context.createConstantSource());
      keeper.offset.value = 0;
      keeper.connect(output);
      keeper.addEventListener("ended", () => {
        if (this.mixer !== graph) return;
        this.retire();
        this.activate();
      }, { once: true });
      keeper.start();
      graph.setLevels(this.levels, context.currentTime);
      graph.setPaused(this.paused, context.currentTime);
      if (this.city) graph.setCity(this.city, context.currentTime);
    });
  };
  private reconcile = () => {
    if (this.life.context?.state === "running" && !this.page.document.hidden) this.activate();
    else this.retire();
  };
  frame(state: SoundFrame) {
    if (this.mixer && this.ctx?.state === "running") this.mixer.frame(state, this.ctx.currentTime);
  }
  play(e: SoundEvent) {
    if (this.mixer && this.ctx?.state === "running") this.mixer.play(e, this.ctx.currentTime);
    else if (e.kind === "ui" && this.page.navigator?.userActivation?.isActive) {
      // Chrome can deliver the first button press before the trusted resume has settled.
      void this.life.unlock().then(() => {
        this.activate();
        if (this.mixer && this.ctx?.state === "running") this.mixer.play(e, this.ctx.currentTime);
      });
    }
  }
  setCity(value: CitySoundState) {
    this.city = value;
    if (this.mixer && this.ctx) this.mixer.setCity(value, this.ctx.currentTime);
  }
  setPaused(value: boolean) {
    this.paused = value;
    if (this.mixer && this.ctx) this.mixer.setPaused(value, this.ctx.currentTime);
  }
  setLevels(value: Readonly<Levels>) {
    for (const key of Object.keys(value) as (keyof Levels)[]) {
      const v = value[key];
      if (v !== undefined && Number.isFinite(v)) this.levels[key] = unit(v);
    }
    if (this.mixer && this.ctx) this.mixer.setLevels(value, this.ctx.currentTime);
  }
  get stats() {
    if (!this.mixer || this.ctx?.state !== "running") return idle;
    this.mixer.balance(this.ctx.currentTime);
    return this.mixer.stats;
  }
  dispose() {
    this.scope.dispose();
  }
}

/** Zero-based gear after hysteresis, using the same gearbox as the synthesized engine. */
export function vehicleGear(record: VehicleRecord, speed: number, previous: number) {
  return selectedGear(speed, record.handling.topSpeed, voicing(record).gears, previous);
}

export function getCitySound(records: readonly VehicleRecord[], page: CityPage = window, device?: Device): CitySound {
  if (page[owner]) return page[owner];
  const size = device ?? (page.matchMedia?.("(pointer: coarse)").matches ? "phone" : "desktop");
  return page[owner] = new LiveCity(records, page, size);
}
