import type { Delivery } from "../src/net/protocol";

// Unlike the city's pose merger, race catch-up keeps each payload opaque.
// Retain up to the reconnection window at three other pages x 20 frames/s.
// Drain in ordered chunks so one resumed page cannot produce a multi-MB batch.
export class CatchUp {
  private frames: Delivery[] = [];

  add(frames: Delivery[]) {
    this.frames.push(...frames);
    if (this.frames.length > 600) this.frames.splice(0, this.frames.length - 600);
  }

  forget(seat: number) {
    this.frames = this.frames.filter(frame => frame[0] !== seat);
  }

  drain() {
    return this.frames.splice(0, 24);
  }

  get empty() {
    return this.frames.length === 0;
  }
}
