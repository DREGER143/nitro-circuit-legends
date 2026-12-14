// Schedule the live mixer's graph on a stereo OfflineAudioContext, using the script's audio clock.
import { Mixer, type Device, type Solo } from "./mixer";
import type { CitySound, SoundRender, VehicleRecord } from "./types";

interface RenderOptions {
  seed?: number;
  device?: Device;
  solo?: Solo;
  observe?: (at: number, stats: CitySound["stats"]) => void;
}

export function createSoundRender(records: readonly VehicleRecord[], options: RenderOptions = {}): SoundRender {
  return {
    async render(script, seconds, sampleRate = 48000) {
      if (!(seconds > 0 && Number.isFinite(seconds))) throw new RangeError("Expected a positive duration");
      const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
      const edge = ctx.createGain();
      edge.connect(ctx.destination);
      const mixer = new Mixer(ctx, edge, records, options.device ?? "desktop", options.seed ?? 1, options.solo);
      try {
        let nextTick = 0;
        for (const command of [...script].sort((a, b) => a.at - b.at)) {
          if (!Number.isFinite(command.at) || command.at < 0 || command.at >= seconds) throw new RangeError("Command outside render");
          while (nextTick < command.at - 0.00001) {
            mixer.tick(nextTick);
            options.observe?.(nextTick, mixer.stats);
            nextTick += 1 / 30;
          }
          nextTick = command.at + 1 / 30;
          if ("frame" in command) mixer.frame(command.frame, command.at);
          else if ("event" in command) mixer.play(command.event, command.at);
          else if ("paused" in command) mixer.setPaused(command.paused, command.at);
          else mixer.setCity(command.city, command.at);
          options.observe?.(command.at, mixer.stats);
        }
        while (nextTick < seconds) {
          mixer.tick(nextTick);
          options.observe?.(nextTick, mixer.stats);
          nextTick += 1 / 30;
        }
        edge.gain.setValueAtTime(1, Math.max(0, seconds - 0.015));
        edge.gain.linearRampToValueAtTime(0, seconds - 1 / sampleRate);
        const result = await ctx.startRendering();
        return { sampleRate: result.sampleRate, channels: [result.getChannelData(0), result.getChannelData(1)] };
      } finally {
        mixer.dispose(ctx.currentTime);
        edge.disconnect();
      }
    }
  };
}
