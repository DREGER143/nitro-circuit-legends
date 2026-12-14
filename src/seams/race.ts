// The core stream's seam (docs/racing-template-streams.md): what one rendered frame of a race shows, the moments of
// that frame, the phases, and the actions the interface may send. Types and constants only; the code behind them
// lives in core's `src/sim/`, `src/input/`, `src/camera/`, `src/net/` and `src/main.ts`. Cars, fx, audio and ui read
// a `RaceView` each frame and never reach into the simulation. Ask core for a change; do not fork this file. Shared
// words come from `./ids`.
//
// Revision 1, November 22, 2026, 00:20 UTC.
// Revision 2, 00:10 UTC, the lead's rulings (docs/racing-template-streams.md "Rulings by the lead"): `invite` and
// `challenge` actions; `TOUCH_STEER_PX` (the ui sends raw -1..1 steer, core smooths and curves); on each
// `ScreenView` a `teach` prompt and the name `tags` core projects from cars' `head`; `best` on the view;
// `MenuMove` for `ui.navigate(move, view)` which core calls from a controller while a menu shows. A seat is an
// identity, not a grid slot: people start at the back of the grid.
//
// Conventions
// - Metres, seconds, radians, metres per second. `y` is up. Yaw 0 faces -Z; yaw grows turning left (seen from above,
//   counter-clockwise): forward = (-sin yaw, 0, -cos yaw), right = (cos yaw, 0, -sin yaw). A model whose nose points
//   to -Z takes `object.rotation.set(pitch, yaw, roll, 'YXZ')`. Steer is +1 full right, -1 full left.
// - The simulation runs at a fixed `SIM_HZ`; a `RaceView` is made once per rendered frame with racers interpolated
//   between the last two steps. `events` are every moment since the previous view, each delivered exactly once.
// - Every field is plain data: it can be copied, compared and sent over the party channel.
import type { GarageChoice } from '../cars/garage-choice';
import type { CarClass, CpuSkill, Item, Phase, RaceEvent, Speed, Surface, Switches } from './ids';

export const SIM_HZ = 120;
/** Seats on the grid; seat 0 starts on pole. A racer keeps its seat for a whole race (colour and number). */
export type Seat = number;

// ---- racers ------------------------------------------------------------------------------------------------------

/** `player`: driven on this screen (one per view). `remote`: a friend on another client. `cpu`: a CPU driver. */
export type RacerKind = 'player' | 'remote' | 'cpu';

/** Where a boost came from; the burst's strength and length differ per source. */
export type BoostSource = 'start' | 'drift' | 'pad' | 'item' | 'nitro' | 'slipstream' | 'recover';

export interface DriftView {
  /** -1 sliding left, +1 sliding right, 0 not drifting. */
  dir: -1 | 0 | 1;
  /** 0 none, 1..MAX_DRIFT_TIER: the burst a release now pays. */
  tier: number;
  /** 0..1 progress toward the next tier (1 at the top tier). */
  charge: number;
  /** Seconds this drift has been held. */
  time: number;
}

export interface BoostView {
  /** The strongest boost running, or null. */
  source: BoostSource | null;
  /** Seconds left. */
  time: number;
  /** 0..1 strength for flames and audio (1 = the strongest burst of the class). */
  power: number;
}

export interface RacerView {
  seat: Seat;
  /** Member id for people, `cpu-<seat>` for CPU drivers. */
  id: string;
  /** Display name; '' for a CPU driver (ui labels it by its number). */
  name: string;
  kind: RacerKind;
  /** Index into `RaceView.views` of the view this racer is driven from, -1 if none. */
  view: number;
  carClass: CarClass;
  finish?: GarageChoice;
  /** Variant index within the class (cars' `carSpec(class, variant)`). */
  variant: number;
  /** PlayDrop avatar asset ref of the driver, when known. */
  avatar?: string;

  // Pose, interpolated for this frame. `y` is the ground (or hover base) under the car; cars add ride height.
  x: number;
  y: number;
  z: number;
  /** Where the nose points (radians, see conventions). */
  yaw: number;
  /** Ground attitude under the car (track height and bank), not body lean. */
  pitch: number;
  roll: number;
  vx: number;
  vy: number;
  vz: number;
  /** Signed forward speed, m/s. */
  speed: number;
  /** speed / the class's top speed on road at this game's speed setting; above 1 while boosting. */
  speedNorm: number;
  /** Angle from the nose to the direction of travel, radians (+ = travelling to the right of the nose). */
  slip: number;
  /** Body loads for lean, squat and dive: longitudinal and lateral acceleration in m/s² (+ = forward, right). */
  accel: number;
  lateral: number;
  /** Smoothed controls as the car applies them: steer -1..1, throttle -1..1 (negative: brake, then reverse). */
  steer: number;
  /** A person's own controls this step, before any assist (lessons are learnt from these): steer -1..1, throttle 0..1.
   * Zero for CPU drivers and for cars this page does not drive. */
  held?: { steer: number; throttle: number; brake?: number };
  throttle: number;
  surface: Surface;
  grounded: boolean;
  /** Seconds in the air (0 on the ground). */
  air: number;

  drift: DriftView;
  boost: BoostView;
  /** 0..1 nitro meter; 0 when the switch is off. */
  nitro: number;
  /** 0..1 slipstream charge behind a rival. */
  draft: number;
  /** Item held, or null. While `itemRoll` > 0 the slot is still spinning and `item` is what it will land on. */
  item: Item | null;
  itemRoll: number;
  /** Seconds of shield left. */
  shield: number;
  /** Hit reaction running: `spin` (rocket, mine), `tumble` (shockwave, big landing) or null, with seconds left. */
  stun: 'spin' | 'tumble' | null;
  stunTime: number;
  /** Seconds left of a recovery (put back on the track); the car is drawn faded and does not collide. */
  recovering: number;
  /** Seat of the nearest rival within 14 m, for the driver's look; -1 if none. */
  near: Seat;

  /** Current lap, 1-based; `laps + 1` once finished. */
  lap: number;
  /** Distance raced since the start line, metres (laps × track length + distance on this lap). */
  progress: number;
  /** Ghost only: the player's time minus the ghost's at the same distance on this lap, seconds (- = ahead). */
  ghostGap?: number | null;
  /** 1-based race position. */
  position: number;
  /** Seconds behind the racer one place ahead; 0 for the leader. */
  gap: number;
  /** Seconds into the current lap. */
  lapTime: number;
  lastLap: number | null;
  bestLap: number | null;
  /** Race time at the line, null until finished. */
  finishTime: number | null;
  wrongWay: boolean;
  /** Seat ready in the lobby / still connected (people only; CPU drivers are always true). */
  present: boolean;
  /** Elimination: knocked out (the car leaves the road: do not draw it, no sound). */
  out?: boolean;
  /** Elimination: last while the leader nears the line; out when the leader crosses it unless it gains a place. */
  danger?: boolean;
}

// ---- moments -------------------------------------------------------------------------------------------------------

/**
 * One moment. `value` by type: countdown 3, 2, 1; driftTier and driftBurst the tier; startBoost the tier 1..3 (1 good,
 * 3 perfect); lap the lap just started; finish and overtake and overtaken the new position; wall, bump, landing and
 * itemHit a 0..1 strength; itemPickup, itemUse, itemHit and shieldBlock carry `item`; bump, overtake, overtaken,
 * itemHit and shieldBlock carry `other` (the other seat; for itemHit the thrower). Positions are where it happened.
 */
export interface RaceMoment {
  type: RaceEvent;
  seat: Seat;
  value: number;
  item?: Item;
  other?: Seat;
  x: number;
  y: number;
  z: number;
}

// ---- things on the track -------------------------------------------------------------------------------------------

/** A thrown or dropped item in the world. */
export interface ProjectileView {
  id: number;
  kind: 'rocket' | 'mine' | 'shockwave';
  owner: Seat;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Seconds since it appeared; a shockwave's radius grows with it. */
  age: number;
  /** For a shockwave: current radius in metres. */
  radius: number;
}

/** State of the track's item boxes, by the index in the track data's box list. */
export interface BoxView {
  index: number;
  /** False while taken; it grows back when true again. */
  active: boolean;
}

// ---- views on one screen -------------------------------------------------------------------------------------------

/** One view of the screen: the whole screen alone, or a split-screen pane. Rect is 0..1 of the canvas, from top-left. */
export interface ScreenView {
  seat: Seat;
  rect: { x: number; y: number; w: number; h: number };
  /** The camera core places for this view this frame (world position, the point it looks at, vertical fov degrees,
   * and its lean about the view axis in radians, right side up +; 0 when absent). */
  camera: { x: number; y: number; z: number; tx: number; ty: number; tz: number; fov: number; roll?: number };
  /** Input this view's player last used, for control glyphs and teaching prompts. */
  device: InputDevice;
  /** Which keys this view's player drives with on a keyboard: all of them alone, or the left (WASD, Space, E) or
   * right (arrows, /, .) half when two players share one keyboard. Name that half's keys in prompts. */
  keys?: KeyboardHalf;
  /** The control to teach in this view now, or null. */
  teach: TeachControl | null;
  /** Name tags of people (not CPU drivers, not this view's own racer) visible in this view. */
  tags: NameTag[];
  /** The seat the camera follows when it is not this view's own racer (elimination: the leader), else null. */
  watching?: Seat | null;
}

export type InputDevice = 'keyboard' | 'gamepad' | 'touch';

export type KeyboardHalf = 'all' | 'left' | 'right';

/** A control core teaches now: shown until the player has used it (or it no longer applies), then dropped. */
export type TeachControl = 'steer' | 'throttle' | 'brake' | 'drift' | 'item' | 'nitro' | 'glide';

/** A person's name tag in one view: x and y are fractions of the view's rect (0..1 from its top-left). */
export interface NameTag {
  seat: Seat;
  x: number;
  y: number;
  /** 1 near, toward 0 far; ui hides a tag below about 0.3. */
  scale: number;
}

// ---- lobby, results, cup -------------------------------------------------------------------------------------------

export type PartyMode = 'solo' | 'online' | 'local';

export interface MemberView {
  /** Grid seat this member drives from. */
  seat: Seat;
  name: string;
  avatar?: string;
  ready: boolean;
  /** Hidden tab, dropped or not answering. */
  away: boolean;
  /** The party leader (runs CPU drivers, items, the clock). */
  leader: boolean;
  /** This screen's own member (in local party: one of this screen's players). */
  you: boolean;
}

export interface LobbyView {
  mode: PartyMode;
  /** `idle`: the first screen. `joining`: entering the room. `lobby`: waiting for Ready n/N. `racing`: in a race or
   * between races. `watching`: arrived during a race, seated at the next start. `error`: see `error`. */
  state: 'idle' | 'joining' | 'lobby' | 'racing' | 'watching' | 'error';
  members: MemberView[];
  /** "Ready n/N". */
  ready: number;
  need: number;
  /** This screen's member has pressed Play. */
  youReady: boolean;
  /** Show the Party button (false only when the host has no party service). */
  partyAvailable: boolean;
  /** Show the local party button (switch `localParty` on, desktop). */
  localAvailable: boolean;
  /** A plain sentence for the player, '' when none. */
  error: string;
}

export interface ResultRow {
  seat: Seat;
  name: string;
  kind: RacerKind;
  carClass: CarClass;
  variant: number;
  position: number;
  /** Race time, or null if the race ended before this racer finished (then ranked by distance). */
  time: number | null;
  bestLap: number | null;
  /** Cup points this race gave (0 when the cup is off). */
  points: number;
  /** Elimination: the lap at whose end this racer was knocked out, else null. */
  outLap?: number | null;
  /** True when `time` is projected (the race closed before this racer crossed the line): show it as about. */
  estimated?: boolean;
}

export interface CupView {
  /** 0-based index of the race being run or just run. */
  race: number;
  races: number;
  /** Points of each racer, ranked; ties broken by the last race. */
  standings: { seat: Seat; points: number; position: number }[];
  /** True after the last race. */
  final: boolean;
}

// ---- the frame -----------------------------------------------------------------------------------------------------

export interface RaceView {
  phase: Phase;
  /** Race clock in seconds: negative during the countdown, 0 at go. */
  time: number;
  /** 3, 2, 1 during the countdown, 0 otherwise. */
  countdown: number;
  laps: number;
  /** Length of one lap in metres. */
  lapLength: number;
  paused: boolean;
  settings: { carClass: CarClass; speed: Speed; cpuSkill: CpuSkill; grid: number; races: number; switches: Switches };
  /** Every racer, by seat. */
  racers: RacerView[];
  /** One per screen pane (one, or two to four in local party). */
  views: ScreenView[];
  /** Moments since the previous view. */
  events: RaceMoment[];
  projectiles: ProjectileView[];
  boxes: BoxView[];
  lobby: LobbyView;
  /** Filled at `finished` and `podium`; ranked. */
  results: ResultRow[];
  /** Null when the cup switch is off. */
  cup: CupView | null;
  /** This game's best time on this track when the `leaderboard` switch is on, else null. */
  best: number | null;
  /** True when the results' Challenge can be sent now: the leaderboard switch on, the track whose board carries
   * challenges, and a host that can send one. The interface shows the button only then. */
  canChallenge?: boolean;
  /** Interpolation share between the last two simulation steps (0..1), for anything else core moves. */
  alpha: number;
  /** Ghost switch: faded cars that race beside the player and touch nothing (your best lap on this track, or the
   * challenge's lap to beat). Same fields as a racer; `seat` is the seat of the player it races beside. Empty when
   * the switch is off or there is no lap yet. Draw faded, no shadow, no sound, no name tag. */
  ghosts?: RacerView[];
  /** Where the jumps leave the ground (metres along the lap, ascending), for the glide lesson. */
  jumps?: readonly number[];
}

// ---- what the interface sends -------------------------------------------------------------------------------------

/**
 * Touch controls core gives meaning to; ui draws them and sends `control` actions from them. `steer` sends -1..1
 * (left to right, from a drag or two halves), the buttons send 1 on press and 0 on release. Throttle is automatic on
 * touch (held unless `brake` is held), so there is no accelerate button. Only the ids of switches that are on are used.
 */
export const TOUCH_CONTROLS = ['steer', 'brake', 'drift', 'item', 'nitro'] as const;
export type TouchControl = (typeof TOUCH_CONTROLS)[number];
/** CSS pixels of sideways thumb drag from where it landed for full steer; the ui sends the raw -1..1, unsmoothed. */
export const TOUCH_STEER_PX = 56;

/** Menu moves core sends with `ui.navigate(move, view)` from a controller while a menu shows. */
export type MenuMove = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back';

export type UiAction =
  /** First screen: race alone against CPU drivers now. In a lobby: this member is ready ("Play"). */
  | { type: 'play' }
  /** First screen: open the online party (the host's invite panel). */
  | { type: 'party' }
  /** First screen: open the local party (split screen) roster. */
  | { type: 'localParty' }
  /** Lobby: open the host's invite panel again. */
  | { type: 'invite' }
  /** Results: challenge friends to beat this time (switch `leaderboard`). */
  | { type: 'challenge' }
  /** Lobby: take back a Play press. */
  | { type: 'unready' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'camera'; view: number }
  /** Results: race the same track again (solo or local; in a party it is the leader's choice, others send `play`). */
  | { type: 'restart' }
  /** Results or cup table: the next race of the cup, or the podium after the last. */
  | { type: 'next' }
  /** Back to the first screen; leaves the room. */
  | { type: 'quit' }
  /** Results: one of the pushes' offers (share, race friends, rewarded turbo, turbo pack; src/pushes.ts). */
  | { type: 'offer'; id: 'pushShare' | 'pushInvite' | 'pushHelp' | 'pushBuy' }
  /** A touch control of view `view` (0 when alone). */
  | { type: 'control'; view: number; control: TouchControl; value: number };

/** What ui is given to send actions. */
export type ActionSink = (action: UiAction) => void;
