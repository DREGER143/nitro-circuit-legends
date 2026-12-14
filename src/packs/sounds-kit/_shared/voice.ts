// A voice is one independently stealable acoustic source, with its own finite release and mixer bus.
import { gain } from "./nodes";
import type { SoundBus } from "./types";

export const gateRelease = 0.004;
export class Voice {
  readonly input: GainNode;
  strength = 0;
  distance = 0;
  selected = false;
  open = false;
  end = Infinity;
  private settledAt = 0;
  constructor(ctx: BaseAudioContext, readonly bus: SoundBus, out: AudioNode) {
    this.input = gain(ctx, 0, out);
  }
  applyGate(at: number, admitAfter: number) {
    if (this.selected === this.open) return;
    const level = this.input.gain;
    level.cancelAndHoldAtTime(at);
    if (at >= this.settledAt) level.setValueAtTime(this.open ? 1 : 0, at);
    if (this.selected) {
      const start = Math.max(at, admitAfter);
      if (start > at) level.linearRampToValueAtTime(0, start);
      this.settledAt = start + gateRelease;
      level.linearRampToValueAtTime(1, this.settledAt);
    } else {
      this.settledAt = at + gateRelease;
      level.linearRampToValueAtTime(0, this.settledAt);
    }
    this.open = this.selected;
  }
}
