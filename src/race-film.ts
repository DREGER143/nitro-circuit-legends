import { listingCards, listingSound } from './listing-presentation';
import { COUNTDOWN } from './sim/race';
import type { ListingPilot } from './listing-pilot';

export interface Shot {
  id: string;
  level: string | null;
  seconds: number;
}
interface Trailer {
  seed: number;
  shots: Record<string, Shot[]>;
  seconds?: number | null;
}
export type FilmConfig = {
  game: { title?: string };
  params: Record<string, unknown>;
  features?: { cup?: boolean };
  levels?: { generate?: { params?: { races?: unknown } } };
  skin: { style: string | null; effectivePalette?: Record<string, string> };
  trailer?: Trailer;
};
type Screen = 'title' | 'race' | 'podium';
export interface RaceFilmOptions {
  config: FilmConfig;
  trackId: string;
  fixedStep: number;
  /** Courses the film covers; by default the cup's (the config's `races`, 1 to 5), or 1 without the cup. */
  races?: number;
  /** A pilot on course `trackIndex` (0 to races - 1). */
  start(live: boolean, seed: number, trackIndex?: number): ListingPilot;
  stage?(pilot: ListingPilot, index: number, screen: Screen, priorPoints: ReadonlyMap<number, number>): void;
  render(): void;
}
type Cue = {
  beat: string;
  shot: number;
  index: number;
  at: number;
  seconds: number;
  screen: Screen;
  pilot?: ListingPilot;
};
type RaceRehearsal = { events: Map<string, number>; closed: number; prior: Map<number, number> };

/** The courses a film covers: the caller's count, or the cup's from the config. */
export function filmRaces(options: Pick<RaceFilmOptions, 'races' | 'config'>) {
  if (options.races !== undefined) return Math.max(1, options.races);
  const cup = options.config.features?.cup ?? true;
  return cup ? Math.max(1, Math.min(5, Number(options.config.levels?.generate?.params?.races) || 3)) : 1;
}

function rehearseCup(options: RaceFilmOptions, seed: number): RaceRehearsal[] {
  const scores = new Map<number, number>();
  const cup: RaceRehearsal[] = [];
  for (let index = 0, races = filmRaces(options); index < races; index++) {
    const pilot = options.start(false, seed + index, index);
    const events = new Map<string, number>();
    let tick = 0;
    for (; !pilot.race.closed && tick * options.fixedStep < 900; tick++) {
      pilot.step(options.fixedStep, false);
      for (const event of pilot.events) if (!events.has(event.type)) events.set(event.type, tick + 1);
      if (!events.has('corner') && pilot.speed > 5 && Math.abs(pilot.yawRate) > 0.16) events.set('corner', tick + 1);
    }
    if (!pilot.race.closed || !pilot.finished) throw Error('The CPU did not finish race ' + (index + 1));
    cup.push({ events, closed: tick, prior: new Map(scores) });
    for (const row of pilot.race.results) scores.set(row.seat, (scores.get(row.seat) ?? 0) + row.points);
  }
  return cup;
}

/**
 * One frame of the page while the listing film runs, before any of the game's own guards (on the title no race is
 * started, on the podium solo steps stop): the frame's time `dt` goes into `clock.acc`, and the director steps in
 * fixed ticks of `fixedStep` (at most 12 a frame; a longer stall is dropped), `beforeStep` running before each.
 * Returns the ticks stepped (0 when the director is not active: the frame is then the game's own).
 */
export function filmFrame(director: { active: boolean; step(dt: number): void } | undefined, dt: number,
  clock: { acc: number }, fixedStep: number, beforeStep?: () => void): number {
  if (!director?.active) return 0;
  clock.acc += dt;
  const ticks = Math.min(12, Math.floor(clock.acc / fixedStep));
  clock.acc = ticks === 12 ? 0 : clock.acc - ticks * fixedStep;
  for (let i = 0; i < ticks; i++) {
    beforeStep?.();
    director.step(fixedStep);
  }
  return ticks;
}

export function validateShots(shots: readonly Shot[]) {
  for (const shot of shots)
    if (shot.level != null) throw Error('Trailer shot ' + shot.id + ': missing race ' + shot.level);
}

export class RaceFilmDirector {
  active = false;
  completed = false;
  shots: Shot[] = [];
  shotIndex = 0;
  screen: Screen = 'race';
  readonly fallbacks: never[] = [];
  private cues: Cue[] = [];
  private cup: RaceRehearsal[] = [];
  private cursor = 0;
  private elapsed = 0;
  private seed = 1;
  private lead = 0;
  private fingerprint = '';
  private pilot!: ListingPilot;
  private cards?: ReturnType<typeof listingCards>;
  private sound?: ReturnType<typeof listingSound>;
  private seen = new Set<string>();
  constructor(private options: RaceFilmOptions) {}

  async prepare(scene: string) {
    if (!['listing-landscape', 'listing-portrait'].includes(scene)) throw Error('Unknown listing scene ' + scene);
    const config = this.options.config;
    const injected = (
      window as Window & {
        __trailerOptions?: {
          shots: Shot[];
          seed: number;
          seconds?: number;
          captureLeadInSeconds?: number;
          title?: string;
          link?: string;
          mapSeed?: number;
        };
      }
    ).__trailerOptions;
    this.shots = structuredClone(injected?.shots ?? config.trailer?.shots[scene.slice(8)] ?? []);
    if (!this.shots.length) throw Error('No listing shots');
    const seconds = injected?.seconds ?? config.trailer?.seconds;
    const sum = this.shots.reduce((a, b) => a + b.seconds, 0);
    if (seconds) for (const shot of this.shots) shot.seconds *= seconds / sum;
    this.seed = injected?.seed ?? config.trailer?.seed ?? 1;
    this.lead = injected?.captureLeadInSeconds ?? 2;
    validateShots(this.shots);
    this.cup = rehearseCup(this.options, this.seed);
    this.plan();
    if (typeof document.createElement === 'function') {
      const response = await fetch('assets/tracks/race-1.json');
      if (!response.ok) throw Error('Cannot read the generated starting track');
      const track = await response.json();
      if (injected?.mapSeed !== undefined && track.seed !== injected.mapSeed)
        throw Error('Listing seed differs from track');
      this.fingerprint = track.fingerprint;
      this.cards = listingCards({
        title: injected?.title || config.game.title || document.title,
        link: injected?.link ?? null,
        carClass: String(config.params.carClass),
        environment: track.environment,
        style: config.skin.style ?? 'arcade',
        colors: config.skin.effectivePalette ?? {},
        track,
      });
      this.sound ??= listingSound();
      const hooks = this.sound.hooks;
      Object.assign((window as unknown as { __listingCapture: object }).__listingCapture, hooks, {
        startAudioCapture: async () => {
          this.lead = 0.8;
          this.reset();
          this.options.render();
          await hooks.startAudioCapture();
        },
      });
    }
    this.reset();
    this.options.render();
  }

  private plan() {
    const final = this.cup.length - 1;
    const dt = this.options.fixedStep;
    this.cues = [];
    this.shots.forEach(({ id, seconds }, shot) => {
      const add = (beat: string, index: number, at: number, length: number, screen: Screen = 'race') => {
        this.cues.push({ beat, shot, index, at: Math.max(0, Math.round(at)), seconds: length, screen });
      };
      if (id === 'start') {
        const title = Math.min(2.3, seconds * 0.32);
        add('title', 0, 0, title, 'title');
        add('grid', 0, Math.max(0, (COUNTDOWN - (seconds - title) * 0.48) / dt), seconds - title);
      } else if (id === 'corner') {
        // Reserve a cut on each middle course, preferring a highlight we have not shown.
        const middle = final >= 2 ? Array.from({ length: final - 1 }, (_, i) => i + 1) : [0];
        const highlights = ['driftBurst', 'overtake', 'boostPad'];
        const shown = new Set<string>();
        const cuts = middle.map(index => {
          const available = highlights.filter(beat => this.cup[index].events.has(beat));
          const beat = available.find(beat => !shown.has(beat)) ?? available[0] ?? 'corner';
          shown.add(beat);
          return { beat, index };
        });
        for (const beat of highlights) {
          if (shown.has(beat)) continue;
          const index = middle.find(index => this.cup[index].events.has(beat));
          if (index !== undefined) cuts.push({ beat, index });
        }
        const weight = cuts.reduce((sum, c) => sum + (c.beat === 'driftBurst' ? 1.5 : 1), 0);
        for (const { beat, index } of cuts) {
          const duration = (seconds * (beat === 'driftBurst' ? 1.5 : 1)) / weight;
          add(beat, index, (this.cup[index].events.get(beat) ?? 0) - (duration * (beat === 'driftBurst' ? 0.65 : 0.5)) / dt, duration);
        }
      } else if (id === 'finish') {
        const end = this.cup[final];
        const podium = this.options.stage && this.options.config.features?.cup ? seconds * 0.45 : 0;
        const finish = seconds - podium;
        add('finish', final, end.events.get('finish')! - (finish * 0.65) / dt, finish);
        if (podium) add('podium', final, end.closed, podium, 'podium');
      } else throw Error('Unknown listing shot ' + id);
    });
  }

  private seek(cue: Cue, live: boolean) {
    const pilot = this.options.start(live, this.seed + cue.index, cue.index);
    for (let i = 0; i < cue.at; i++) pilot.step(this.options.fixedStep, false);
    return pilot;
  }
  private reset() {
    // Prepare each cut before recording. No long physics replay or camera flight inside the take.
    if (this.options.stage) for (const cue of this.cues) cue.pilot = this.seek(cue, false);
    this.active = true;
    this.completed = false;
    this.seen.clear();
    this.begin(0);
  }
  private begin(index: number) {
    this.cursor = index;
    const cue = this.cues[index];
    this.elapsed = 0;
    this.shotIndex = cue.shot;
    this.screen = cue.screen;
    this.pilot = cue.pilot ?? this.seek(cue, true);
    this.options.stage?.(this.pilot, cue.index, cue.screen, this.cup[cue.index].prior);
    if (cue.screen !== 'race') this.seen.add(cue.screen);
    this.card();
  }
  get shotTime() {
    return this.elapsed;
  }
  private duration() {
    return this.cues[this.cursor].seconds + (this.cursor === 0 ? this.lead : 0);
  }
  private card() {
    const opening = this.cursor === 0 && this.elapsed < Math.min(2.5, this.shots[0].seconds / 2) + this.lead;
    const closing =
      this.cursor === this.cues.length - 1 &&
      this.elapsed >= this.duration() - Math.min(3, this.shots[this.shotIndex].seconds / 2);
    if (closing || this.completed) this.cards?.('closing');
    else if (!opening) this.cards?.('hidden');
    else this.cards?.(this.options.stage && this.screen === 'title' ? 'native' : 'opening');
  }
  step(dt: number) {
    if (!this.active) return;
    if (this.screen === 'race') {
      this.pilot.step(dt);
      for (const event of this.pilot.events) this.seen.add(event.type);
      if (this.cues[this.cursor].beat === 'grid' && this.pilot.speed > 1) this.seen.add('grid');
    }
    if (this.completed) return;
    this.elapsed += dt;
    if (this.elapsed + 1e-9 >= this.duration()) {
      if (this.cursor + 1 < this.cues.length) this.begin(this.cursor + 1);
      else this.completed = true;
    }
    this.card();
  }
  inspect() {
    const cue = this.cues[this.cursor];
    return {
      active: this.active,
      completed: this.completed,
      shotIndex: this.shotIndex,
      shot: this.shots[this.shotIndex]?.id,
      level: 'race-' + ((cue?.index ?? 0) + 1),
      levels: this.cues.map((c) => 'race-' + (c.index + 1)),
      fallbacks: [],
      fingerprint: this.fingerprint,
      elapsed: this.elapsed,
      speed: this.pilot?.speed ?? 0,
      phase: this.pilot?.phase,
      finished: this.pilot?.finished ?? false,
      grid: this.pilot?.race.entrants.length,
      beat: cue?.beat,
      seen: [...this.seen],
      cuts: this.cues.map(({ beat, at, index, seconds }) => ({ beat, at, index, seconds })),
    };
  }
}
