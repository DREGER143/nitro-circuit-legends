/**
 * The frame guard: keeps the race smooth on a device that cannot draw the full budget in time (a phone or a notebook
 * with a weak graphics chip). Every two seconds it compares the frame rate the race achieved with the rate this
 * screen can deliver: the target (60 or 30 fps), or less on a panel slower than the target, never below 48 Hz so a
 * device that holds back its own refreshes cannot hide its slowness. A capable device on any panel (a 75 or 90 Hz
 * notebook alternates short and long frames around the cap) achieves the target and never moves. When the rate falls
 * short the guard takes one step down a ladder: a smaller drawing buffer, then a smaller shadow map, and on a 60 fps
 * tier finally a steady 30 fps. After a stretch of full-rate windows it tries the step above again; a step that brings
 * the shortfall back is given up and the next try waits twice as long. None of this reaches a shader: buffer size,
 * shadow map size and pacing are render state, so no step compiles anything.
 *
 * `params.quality` `auto` (default) starts at the top and adapts; `low` starts one step down and adapts; `high` keeps
 * the full budget and never adapts (the behaviour up to 0.17.0). `params.frameRate` `30` caps every device at 30 fps.
 */

export interface GuardStep {
  /** Share of the budget's drawing buffer edge (the canvas keeps its CSS size and is scaled up). */
  readonly scale: number;
  /** Share of the budget's shadow map edge. */
  readonly shadow: number;
  /** Draw at 30 fps on a 60 fps tier. */
  readonly halfRate: boolean;
}

/** The ladder for a tier drawing at `fps`: a 30 fps tier has no half-rate step. */
export function guardLadder(fps: 30 | 60): readonly GuardStep[] {
  const steps: GuardStep[] = [
    { scale: 1, shadow: 1, halfRate: false },
    { scale: 0.85, shadow: 1, halfRate: false },
    { scale: 0.72, shadow: 0.5, halfRate: false },
    { scale: 0.6, shadow: 0.5, halfRate: false },
    { scale: 0.5, shadow: 0.25, halfRate: false },
  ];
  if (fps === 60) steps.push({ scale: 0.5, shadow: 0.25, halfRate: true });
  return steps;
}

export type Quality = 'auto' | 'low' | 'high';
export const QUALITIES: readonly Quality[] = ['auto', 'low', 'high'];
export type FrameRate = 'auto' | '30';
export const FRAME_RATES: readonly FrameRate[] = ['auto', '30'];

/** Where the guard starts and whether it moves: `high` stays at the top, `low` starts one step down. */
export function guardStart(quality: string): { level: number; adaptive: boolean } {
  if (quality === 'high') return { level: 0, adaptive: false };
  return { level: quality === 'low' ? 1 : 0, adaptive: true };
}

/** How long one look at the frames lasts. */
const WINDOW_MS = 2000;
/** The fewest drawn frames a look needs. */
const WINDOW_FRAMES = 8;
/** After a change the frames settle (the new buffer, a resized shadow map) before the guard looks again. */
const SETTLE_MS = 1000;
/** A gap longer than this is not a frame: a hidden page, a breakpoint, a stalled tab. */
const GAP_MS = 1000;
/** The longest frames of a look are left out (a course being built, a collection, a one-off hitch). */
const TRIM = 0.05;
/** Step down when a look achieves less than this share of the deliverable rate. */
const SLOW = 0.9;
/** A look at this share or better counts towards trying the step above. */
const FULL = 0.97;
/** The slowest panel the guard accepts as the limit; a slower refresh counts against the device. */
const MIN_PANEL_HZ = 48;
/** On-time time before the first try upwards, and the longest wait after failed tries. */
const FIRST_TRY_MS = 8000;
const LONGEST_TRY_MS = 64000;

export interface FrameGuard {
  readonly level: number;
  readonly step: GuardStep;
  readonly ladder: readonly GuardStep[];
  readonly adaptive: boolean;
  /** The target the frames are judged against (30 on a half-rate step). */
  readonly targetFps: 30 | 60;
  /** Every animation-frame callback, drawn or skipped by the pacer: how fast the screen refreshes. */
  observe(now: number): void;
  /**
   * One drawn frame, `interval` ms after the previous drawn one, at page time `now`. True when the step changed: the
   * caller resizes the buffer, the shadow map and, on a half-rate change, the pacer.
   */
  sample(interval: number, now: number): boolean;
  /** Forget the current look (a new course, the page shown again). */
  reset(now: number): void;
}

/** Frames per second of a look's frame intervals, the longest few left out. */
export function trimmedRate(intervals: number[]): number {
  const sorted = [...intervals].sort((a, b) => a - b);
  const keep = Math.max(1, sorted.length - Math.floor(sorted.length * TRIM));
  let sum = 0;
  for (let i = 0; i < keep; i++) sum += sorted[i];
  return (1000 * keep) / Math.max(1e-6, sum);
}

/**
 * The screen's refresh in Hz from animation-frame gaps (their median: callback jitter does not move it), or Infinity
 * when none were seen. A device that holds back its own refreshes reads slower here; the guard's 48 Hz floor keeps
 * that from excusing it.
 */
export function panelHz(gaps: number[]): number {
  if (gaps.length < 4) return Infinity;
  const sorted = [...gaps].sort((a, b) => a - b);
  return 1000 / sorted[Math.floor(sorted.length / 2)];
}

/** `level` holds the guard on one step (a local page looking at it); otherwise `quality` says where it starts. */
export function createFrameGuard(options: { fps: 30 | 60; quality?: string; level?: number }): FrameGuard {
  const ladder = guardLadder(options.fps);
  const held = typeof options.level === 'number' && Number.isFinite(options.level);
  const start = held ? { level: Math.round(options.level!), adaptive: false } : guardStart(options.quality ?? 'auto');
  const floor = Math.max(0, Math.min(start.level, ladder.length - 1));
  let level = floor;
  let windowStart = -1;
  const intervals: number[] = [], gaps: number[] = [];
  let lastCallback = -1;
  let settleUntil = 0;
  let cleanMs = 0, tryAfter = FIRST_TRY_MS;
  /** The level a try upwards left; a slow look right after the try goes back to it. */
  let tryingFrom = -1;

  const target = () => (ladder[level].halfRate ? 30 : options.fps);
  const clear = () => { windowStart = -1; intervals.length = 0; gaps.length = 0; };
  const move = (next: number, now: number) => {
    level = next;
    clear();
    settleUntil = now + SETTLE_MS;
    cleanMs = 0;
  };

  return {
    get level() { return level; },
    get step() { return ladder[level]; },
    ladder,
    adaptive: start.adaptive,
    get targetFps() { return target(); },
    observe(now) {
      if (!start.adaptive) return;
      const gap = lastCallback < 0 ? 0 : now - lastCallback;
      lastCallback = now;
      // Between looks (settling, not started) keep only a bounded recent record.
      if (gap > 2 && gap < GAP_MS) { if (gaps.length >= 1024) gaps.splice(0, 512); gaps.push(gap); }
    },
    sample(interval, now) {
      if (!start.adaptive || now < settleUntil) return false;
      if (!(interval > 0) || interval > GAP_MS) return false;
      if (windowStart < 0) { clear(); windowStart = now; return false; }
      intervals.push(interval);
      const span = now - windowStart;
      if (span < WINDOW_MS || intervals.length < WINDOW_FRAMES) return false;
      const rate = trimmedRate(intervals);
      const deliverable = Math.min(target(), Math.max(MIN_PANEL_HZ, panelHz(gaps)));
      clear();
      windowStart = now;
      if (rate < deliverable * SLOW) {
        if (tryingFrom >= 0) {
          // The step above was too much after all: back down, and wait twice as long before the next try.
          const back = tryingFrom;
          tryingFrom = -1;
          tryAfter = Math.min(LONGEST_TRY_MS, tryAfter * 2);
          move(back, now);
          return true;
        }
        if (level >= ladder.length - 1) return false;
        move(level + 1, now);
        return true;
      }
      // A look that holds up after a try keeps the new step, and the next try comes sooner again.
      if (tryingFrom >= 0) { tryingFrom = -1; tryAfter = Math.max(FIRST_TRY_MS, tryAfter / 2); }
      if (rate < deliverable * FULL) { cleanMs = 0; return false; }
      cleanMs += span;
      if (level <= floor || cleanMs < tryAfter) return false;
      tryingFrom = level;
      move(level - 1, now);
      return true;
    },
    reset(now) {
      clear();
      settleUntil = Math.max(settleUntil, now + SETTLE_MS);
    },
  };
}
