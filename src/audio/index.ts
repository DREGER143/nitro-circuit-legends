import type { AudioDeps, CarsEvent, CarsFrame, CarsRacer, RaceAudio, Vec3 } from "../seams/cars";
import { createCues, cueKey } from "./cues";
import { RaceMusic } from "./music";
import { unit } from "./synthesis";
import { CarVoice, Graph, materials, projectileVoice } from "./voices";

interface Position { distance: number; gain: number; pan: number }
function locate(at: Vec3, listeners: readonly CarsRacer[], out: Position = { distance: 0, gain: 0, pan: 0 }): Position {
  let nearest = Infinity, pan = 0;
  for (const r of listeners) {
    const dx = at[0] - r.position[0], dy = at[1] - r.position[1], dz = at[2] - r.position[2];
    const squared = dx * dx + dy * dy + dz * dz;
    if (squared >= nearest) continue;
    nearest = squared;
    // Rotate car-local +X into world space. It points towards the driver's LEFT ear.
    const q = r.rotation, x = q[0], y = q[1], z = q[2], w = q[3];
    const left = dx * (1 - 2 * (y * y + z * z)) + dy * 2 * (x * y + w * z) + dz * 2 * (x * z - w * y);
    pan = -.90 * left / Math.sqrt(Math.max(4, squared));
  }
  const distance = Math.sqrt(nearest);
  out.distance = distance;
  out.pan = pan;
  out.gain = unit((56 - distance) / 12) / (1 + .087 * distance);
  return out;
}

const byDistance = (a: { pos: Position }, b: { pos: Position }) => a.pos.distance - b.pos.distance;

interface Shot {
  source: AudioBufferSourceNode;
  level: GainNode;
  pan: StereoPannerNode;
  end: number;
  priority: number;
  retiring: boolean;
  /** A finish's crowd and fanfare: one at a time (a new one takes over from the last). */
  crowd: boolean;
}

export function createAudio({context: ctx, output, tier, music}: AudioDeps): RaceAudio {
  const graph = new Graph(ctx);
  const gate = graph.gain(1, output);
  const ceiling = graph.own(ctx.createWaveShaper());
  // Linear through normal playing levels, soft knee above .64, both channels bounded at .92.
  ceiling.curve = Float32Array.from({length: 2049}, (_, i) => {
    const x = (i - 1024) / 1024;
    return Math.abs(x) < .64 ? x : Math.sign(x) * (.64 + .28 * Math.tanh((Math.abs(x) - .64) / .28));
  });
  ceiling.connect(gate);
  const mix = graph.own(ctx.createDynamicsCompressor());
  mix.threshold.value = -13;
  mix.knee.value = 8;
  mix.ratio.value = 5;
  mix.attack.value = .005;
  mix.release.value = .13;
  mix.connect(ceiling);

  const media = materials(graph, mix), cues = createCues(ctx);
  // The music exists only while its switch is on: no node, no buffer and no per-frame work when it is off (it is
  // built on the first `setMusic` that turns it on). Absent settings keep the default: on, arcade.
  let score: RaceMusic | null = !music || music.on ? new RaceMusic(ctx, mix, music) : null;
  /** Whether the race's frames have begun (a score built later starts at once). */
  let started = false;
  const mobile = tier === "mobile";
  const cars = new Map<number, CarVoice>();
  const pool = {
    listeners: [] as CarsRacer[],
    heard: new Set<number>(),
    rivals: [] as { r: CarsRacer; pos: Position }[],
    nearby: [] as { p: CarsFrame["projectiles"][number]; pos: Position }[],
  };
  const shots = new Set<Shot>();
  // Eight motors, four shared beds, one score and its brief release on a style change.
  const shotLimit = (mobile ? 20 : 40) - 14;
  const ordnance = Array.from({length: mobile ? 2 : 4}, () => projectileVoice(graph, media, mix));
  let serial = 0, paused = false, framePaused = false, muted = false, disposed = false;

  function closeShot(s: Shot) {
    s.source.onended = null;
    s.source.disconnect();
    s.level.disconnect();
    s.pan.disconnect();
    shots.delete(s);
  }

  function retire(s: Shot, now: number) {
    if (s.retiring || s.end <= now) return;
    s.retiring = true;
    s.end = Math.min(s.end, now + .008);
    s.level.gain.cancelAndHoldAtTime(now);
    s.level.gain.linearRampToValueAtTime(0, s.end);
    s.source.stop(s.end);
  }

  function mute() {
    const next = paused || framePaused;
    if (next === muted || disposed) return;
    muted = next;
    score?.mute(muted);
    const at = ctx.currentTime;
    gate.gain.cancelAndHoldAtTime(at);
    gate.gain.linearRampToValueAtTime(muted ? 0 : 1, at + (muted ? .008 : .023));
    if (muted) for (const s of shots) retire(s, at);
  }

  function play(event: CarsEvent, gain: number, pan: number, own: boolean, at: number) {
    const buffer = cues.get(cueKey(event));
    if (!buffer || gain <= 0) return;
    const signal = event.type === "go" || event.type === "countdown" || event.type === "finish" || event.type === "eliminated";
    const priority = (own ? 2 : 0) + (signal ? 1.5 : 0) + gain;
    const crowd = event.type === "finish";
    if (crowd) for (const s of shots) if (s.crowd && !s.retiring) retire(s, at);
    // Leave one source for the overlap of a short release with a more important local cue.
    if (shots.size >= shotLimit - 1) {
      if (shots.size >= shotLimit) return;
      let victim: Shot | undefined;
      for (const s of shots) if (!s.retiring && s.priority <= priority && (!victim || s.priority < victim.priority || (s.priority === victim.priority && s.end < victim.end))) victim = s;
      if (!victim) return;
      retire(victim, at);
    }
    const source = ctx.createBufferSource(), level = ctx.createGain(), stereo = ctx.createStereoPanner();
    source.buffer = buffer;
    const strength = event.strength === undefined ? 1 : unit(event.strength);
    const variation = ((++serial * 7) % 13 - 6) * .003;
    const rate = signal ? 1 : 1 + variation + (1 - strength) * .30;
    source.playbackRate.value = rate;
    level.gain.value = .84 * gain * (.28 + .72 * strength);
    stereo.pan.value = pan;
    if (event.type === "overtake" || event.type === "overtaken") {
      const side = pan === 0 ? (event.other ?? serial) % 2 ? -1 : 1 : Math.sign(pan);
      stereo.pan.setValueAtTime(pan + side * .28 * (1 - Math.abs(pan)), at);
      stereo.pan.linearRampToValueAtTime(pan - side * .5 * (1 - Math.abs(pan)), at + .23);
    }
    source.connect(level).connect(stereo).connect(mix);
    const shot: Shot = {source, level, pan: stereo, end: at + buffer.duration / rate, priority, retiring: false, crowd};
    shots.add(shot);
    source.onended = () => closeShot(shot);
    source.start(at);
    source.stop(shot.end);
  }

  return {
    update(frame, dt) {
      if (disposed) return;
      framePaused = frame.paused;
      mute();
      score?.update(frame);
      started = true;
      if (muted) return;
      const at = ctx.currentTime;
      // onended is a task on the main thread, and can arrive after the next rendered frame.
      for (const s of shots) if (s.end <= at) closeShot(s);
      // Pooled per-frame lists: nothing allocated while racing.
      const listeners = pool.listeners;
      listeners.length = 0;
      for (let l = 0; l < frame.local.length; l++)
        for (let j = 0; j < frame.racers.length; j++) if (frame.racers[j].seat === frame.local[l]) listeners.push(frame.racers[j]);
      const balance = 1 / Math.sqrt(Math.max(1, listeners.length));
      const seatPan = (i: number) => listeners.length > 1 ? .32 * (2 * i / (listeners.length - 1) - 1) : 0;
      const heard = pool.heard;
      heard.clear();
      const step = Math.min(.2, Math.max(0, dt));
      const engine = (r: CarsRacer, own: boolean, level: number, pan: number) => {
        let voice = cars.get(r.seat);
        if (!voice) { voice = new CarVoice(graph, media, mix); cars.set(r.seat, voice); }
        heard.add(r.seat);
        // Knocked out: the engine dies away in under a second while the car coasts.
        // Away (hidden or offline page): silent.
        voice.update(r, own, r.present === false ? 0 : r.out ? level * Math.max(0, 1 - r.outFor / 0.8) : level, pan, at, step);
      };
      for (let i = 0; i < listeners.length; i++) engine(listeners[i], true, balance, seatPan(i));
      const rivals = pool.rivals;
      let count = 0;
      for (let j = 0; j < frame.racers.length; j++) {
        const r = frame.racers[j];
        if (heard.has(r.seat)) continue;
        const slot = rivals[count] ??= { r, pos: { distance: 0, gain: 0, pan: 0 } };
        slot.r = r;
        locate(r.position, listeners, slot.pos);
        count++;
      }
      rivals.length = count;
      rivals.sort(byDistance);
      for (let j = 0; j < Math.min(count, mobile ? 1 : 3); j++) {
        const { r, pos } = rivals[j];
        if (pos.gain > 0) engine(r, false, pos.gain * .50 * balance, pos.pan);
      }
      cars.forEach((v, seat) => { if (!heard.has(seat)) v.mute(at); });
      const stands = frame.phase === "countdown" || frame.phase === "finished" || frame.phase === "podium"
        || listeners.some(r => r.finished);
      media.crowd.write(stands && listeners.length ? .065 : 0, at);

      const nearby = pool.nearby;
      let shotsNear = 0;
      for (let j = 0; j < frame.projectiles.length; j++) {
        const p = frame.projectiles[j];
        if (p.kind === "shockwave") continue;
        const slot = nearby[shotsNear] ??= { p, pos: { distance: 0, gain: 0, pan: 0 } };
        slot.p = p;
        locate(p.position, listeners, slot.pos);
        shotsNear++;
      }
      nearby.length = shotsNear;
      nearby.sort(byDistance);
      for (const [i, voice] of ordnance.entries()) {
        const target = nearby[i];
        const level = target?.pos.gain ?? 0;
        const rocket = target?.p.kind === "rocket";
        const age = target?.p.age ?? 0;
        voice.rocket.level.write(rocket ? level * .76 : 0, at);
        if (rocket) voice.rocket.hz.write(1550 + 450 * Math.exp(-age * 2), at);
        voice.mine.level.write(!rocket && age % .91 < .12 ? level * .91 : 0, at);
        voice.pan.write(target?.pos.pan ?? 0, at);
      }

      for (const event of frame.events) {
        const global = event.type === "countdown" || event.type === "go";
        if (global) { if (listeners.length) play(event, 1, 0, true, at); continue; }
        const index = listeners.findIndex(r => r.seat === event.seat);
        if (index >= 0) play(event, balance, seatPan(index), true, at);
        else {
          const pos = locate(event.at, listeners);
          play(event, pos.gain * .42 * balance, pos.pan, false, at);
        }
      }
    },
    setMusic(settings) {
      if (disposed) return;
      if (score) score.set(settings);
      else if (settings.on) {
        score = new RaceMusic(ctx, mix, settings);
        score.mute(muted);
        if (started) score.begin();
      }
    },
    pause() { paused = true; mute(); },
    resume() { paused = false; mute(); },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const s of shots) { s.source.stop(); closeShot(s); }
      score?.dispose();
      score = null;
      graph.dispose();
      cars.clear();
    },
  };
}
