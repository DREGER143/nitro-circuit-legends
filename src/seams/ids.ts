// Shared words of the track racing template. The lead's file: ask for a change, do not fork it.
// Every id here is also a value a creator's config may carry, so renaming one is a contract change.

export const CAR_CLASSES = ['kart', 'regular', 'scifi'] as const;
export type CarClass = (typeof CAR_CLASSES)[number];

export const CAMERAS = ['chase', 'cockpit', 'both'] as const;
export type CameraSetting = (typeof CAMERAS)[number];

export const ENVIRONMENTS = ['circuit', 'coast', 'canyon', 'neon', 'alpine', 'volcano'] as const;
export type Environment = (typeof ENVIRONMENTS)[number];

export const TRACK_LENGTHS = ['short', 'medium', 'long'] as const;
export type TrackLength = (typeof TRACK_LENGTHS)[number];

export const TRACK_LAYOUTS = ['flowing', 'technical', 'mixed'] as const;
export type TrackLayout = (typeof TRACK_LAYOUTS)[number];

/**
 * How much height a generated track has. No track is flat. `auto` is the car class's own: `gentle` for regular,
 * `rolling` for scifi, `wild` for kart (owner, November 22, 2026).
 */
export const ELEVATIONS = ['auto', 'gentle', 'rolling', 'wild'] as const;
export type Elevation = (typeof ELEVATIONS)[number];
export const CLASS_ELEVATION: Record<CarClass, Exclude<Elevation, 'auto'>> = {
  regular: 'gentle',
  scifi: 'rolling',
  kart: 'wild',
};

export const SPEEDS = ['relaxed', 'fast', 'extreme'] as const;
export type Speed = (typeof SPEEDS)[number];

/**
 * How quickly a person's car answers the wheel (keys, stick and touch). `quick` is the default since 0.17.0:
 * a faster wheel, earlier turn-in and full key steering at launch. `classic` is the response up to 0.16.0, `sharp`
 * the most direct. CPU drivers keep the class's own handling.
 */
export const STEERINGS = ['quick', 'classic', 'sharp'] as const;
export type Steering = (typeof STEERINGS)[number];

export const CPU_SKILLS = ['easy', 'normal', 'hard'] as const;
export type CpuSkill = (typeof CPU_SKILLS)[number];

/** `auto` is the environment's own time of day. */
export const TIMES = ['auto', 'day', 'dusk', 'night'] as const;
export type TimeOfDay = (typeof TIMES)[number];

/** The switches of `template.json`. Off removes rules, objects, controls, interface and SDK calls. */
// elimination: a knockout race, each time the leader completes a lap whoever is last is out. ghost: your best lap
// on this track (or the lap to beat from a challenge) races beside you as a faded car. hazards: moving obstacles of
// the environment (tracks places and draws them; a hit spins, never stops). music: cars plays it; core gives the
// phase and the final lap. assist: a stay-on-track guide for every person on every lap (on by default): it eases the
// wheel and the throttle only when the car would leave the road within 0.6 s, and steps aside for a drift, a brake or
// a lift, a jump, a side ramp or a pad at the road's edge. reviewPush, socialPush, monetizationPush: the three pushes
// at the race results (pushes.ts); they never change a race's rules or its leaderboard.
export const SWITCHES = [
  'party',
  'localParty',
  'rivals',
  'drift',
  'boostPads',
  'items',
  'nitro',
  'cup',
  'minimap',
  'leaderboard',
  'elimination',
  'ghost',
  'hazards',
  'music',
  'assist',
  'garage',
  'reviewPush',
  'socialPush',
  'monetizationPush',
] as const;
export type Switch = (typeof SWITCHES)[number];
export type Switches = Record<Switch, boolean>;
/** Switches a game starts with off when its config does not say; every other one starts on. */
export const SWITCHES_OFF_BY_DEFAULT: readonly Switch[] = ['localParty', 'nitro', 'cup', 'elimination', 'ghost', 'hazards', 'garage'];
/** The modes that change the race itself: tests that mean "every ordinary system on" leave these off. */
export const RACE_MODES: readonly Switch[] = ['elimination', 'ghost', 'hazards', 'assist'];

/** Generic names on purpose: a creator's game renames them in its own data. */
export const ITEMS = ['burst', 'shield', 'rocket', 'mine', 'shockwave'] as const;
export type Item = (typeof ITEMS)[number];

/** What a wheel or a hover pad is over. `rough` is off the track; `air` is a jump. */
export const SURFACES = ['road', 'kerb', 'pad', 'rough', 'air'] as const;
export type Surface = (typeof SURFACES)[number];

export const PHASES = ['lobby', 'countdown', 'racing', 'finished', 'podium'] as const;
export type Phase = (typeof PHASES)[number];

/** Moments of a race, published by core each step; cars, fx, audio and ui react to them (the impact map). */
export const RACE_EVENTS = [
  'countdown',
  'go',
  'startBoost',
  'driftStart',
  'driftTier',
  'driftBurst',
  'boostPad',
  'nitro',
  'itemPickup',
  'itemUse',
  'itemHit',
  'shieldBlock',
  'wall',
  'bump',
  'jump',
  'landing',
  'glide',
  'slipstream',
  'overtake',
  'overtaken',
  'recover',
  'lap',
  'finalLap',
  'finish',
  /** Elimination: this racer is last while the leader nears the line (value: seconds left, about). */
  'lastWarning',
  /** Elimination: this racer is out (value: places left in the race). */
  'eliminated',
  /** A moving hazard hit this racer (value: strength 0..1). */
  'hazardHit',
] as const;
export type RaceEvent = (typeof RACE_EVENTS)[number];

/** People and CPU drivers together. */
export const MAX_GRID = 8;
/** People in an online party or on one split screen. */
export const MAX_PARTY = 4;
/** Drift charge: 0 is none, 3 is the strongest burst. */
export const MAX_DRIFT_TIER = 3;
