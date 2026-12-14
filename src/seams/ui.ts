// The interface seam: every screen, drawn from a viewer model, sending actions. The ui stream's file.
// Revision 2, November 22, 2026, after the lead's rulings (docs/racing-template-streams.md "Rulings by the lead").
//
// Who calls it: core's `src/main.ts` makes one `Ui` with `createUi(root, skin, options)`, turns each `RaceView` into
// a `UiFrame` with the pure adapter `uiFrame(view, extras)` (`src/ui/frame.ts`) and calls `render(frame)` once per
// drawn frame (the ui only touches the DOM where a value changed). It calls `setTrack` for each race's minimap,
// `setCorners` from the SDK's reserved corners and `navigate` from a controller while a menu shows. The ui handles
// the keyboard and the pointer in menus itself, owns the pointer events of the touch controls it draws, and sends
// everything back as core's `UiAction`s.

import type { createGarage } from '../garage';
import type { CarClass, Item, Phase, RaceEvent, Switches } from './ids';
import type { BoostSource, InputDevice, KeyboardHalf, MenuMove, PartyMode, RacerKind, TeachControl, UiAction } from './race';
import type { MinimapOutline, TrackTime } from './track';
import type { Environment } from './ids';

export type { UiAction, ActionSink, MenuMove, TouchControl } from './race';
export { TOUCH_CONTROLS, TOUCH_STEER_PX } from './race';

/* ------------------------------------------------------------------ looks */

/** Three interface styles: three shape languages, typefaces, icon treatments and motions, not three colours. */
export const UI_STYLES = ['arcade', 'motorsport', 'hover'] as const;
export type UiStyle = (typeof UI_STYLES)[number];

/** Three palettes; any palette goes with any style. Slots are declared in `src/ui/skin.json`. */
export const UI_PALETTES = ['daylight', 'sunset', 'midnight'] as const;
export type UiPalette = (typeof UI_PALETTES)[number];

/** The skin the ui draws with: the resolved `config.skin`. */
export interface UiSkin {
  style: UiStyle;
  /** Every declared slot resolved to `#rrggbb` (slot defaults, then the palette, then the creator's overrides). */
  colors: Readonly<Record<string, string>>;
  /** Bound image slots as urls; a missing slot draws its authored fallback. */
  images?: Readonly<Partial<Record<'logo' | 'hero' | 'billboard', string>>>;
}

export interface UiOptions {
  /** The creator's listing name for the first screen, or null for no title. Never the template's name. */
  title: string | null;
  /** Inside the PlayDrop host: the host draws Pause, Audio and Party, so the game draws no pause button. */
  hosted: boolean;
  switchCamera?: boolean;
  garage?: Pick<ReturnType<typeof createGarage>, 'kind' | 'screen'>;
  /** The pushes' offers on the race results (src/pushes.ts), read each drawn frame; none when every push is off. */
  offers?: { list(): readonly UiOffer[]; note(): string };
}

/** One results offer: a button with its id, a short line under it and, for a purchase, its price. */
export interface UiOffer { id: 'pushShare' | 'pushInvite' | 'pushHelp' | 'pushBuy'; label: string; note?: string; price?: string; disabled?: boolean }

/* ------------------------------------------------------------------ the frame the ui draws (built by `uiFrame`) */

/** What fills the screen. Countdown and racing are `race`; the cup table follows `results` inside the ui. */
export type UiScreen = 'title' | 'lobby' | 'race' | 'results' | 'podium';

/** One racer, for the minimap, the lobby seats, the results and the cup table. */
export interface UiRacer {
  seat: number;
  /** A person's name, or a CPU driver's race number as two digits ("07"), drawn as its number plate. */
  name: string;
  kind: RacerKind;
  carClass: CarClass;
  /** Cars' seat colour and car number. */
  color: string;
  number: number;
  position: number;
  /** Map position, 0..1 across the outline's longer side (from `MinimapOutline.toMap`); null before `setTrack`. */
  u: number;
  v: number;
  /** Heading on the map, radians, screen space. */
  heading: number;
  finished: boolean;
  /** People: connected and not away. */
  present: boolean;
  /** Elimination: knocked out (not on the map). */
  out: boolean;
}

/** One local player's HUD: the whole screen, or one pane of a split screen. */
export interface UiHud {
  /** Index into `RaceView.views`. */
  view: number;
  seat: number;
  rect: { x: number; y: number; w: number; h: number };
  device: InputDevice;
  /** Which keys this pane's player drives with on a keyboard: all, or the left or right half of a shared one. */
  keys: KeyboardHalf;
  teach: TeachControl | null;
  /** People's name tags in this pane: fractions of the pane, scale 1 near; hidden below 0.3. */
  tags: readonly { seat: number; x: number; y: number; scale: number }[];
  position: number;
  racers: number;
  lap: number;
  laps: number;
  /** Race clock, seconds (negative in the countdown). */
  time: number;
  lapTime: number;
  lastLap: number | null;
  bestLap: number | null;
  /** Shown speed in the chosen unit, whole numbers, and 0..1+ of the class's top speed for gauges. */
  speed: number;
  speedNorm: number;
  boost: BoostSource | null;
  boostPower: number;
  driftTier: number;
  driftCharge: number;
  /** 0..1, or null when the `nitro` switch is off. */
  nitro: number | null;
  /** Null when the `items` switch is off; '' when the slot is empty. */
  item: Item | '' | null;
  itemRolling: boolean;
  shield: boolean;
  wrongWay: boolean;
  finishTime: number | null;
  /** Elimination: this pane's racer is last while the leader nears the line. */
  danger: boolean;
  /** Elimination: this pane's racer is out; `watching` is the seat its camera follows (the leader), else null. */
  out: boolean;
  watching: number | null;
  /** Ghost: seconds to this racer's ghost on the same lap distance (+ behind, - ahead), null without a ghost. */
  ghostGap: number | null;
}

export interface UiMoment {
  type: RaceEvent;
  seat: number;
  value: number;
  item?: Item;
  other?: number;
}

export interface UiMember {
  seat: number;
  name: string;
  color: string;
  ready: boolean;
  away: boolean;
  you: boolean;
}

export interface UiLobby {
  mode: PartyMode;
  state: 'idle' | 'joining' | 'lobby' | 'racing' | 'watching' | 'error';
  members: readonly UiMember[];
  ready: number;
  need: number;
  youReady: boolean;
  partyAvailable: boolean;
  localAvailable: boolean;
  error: string;
}

export interface UiResult {
  seat: number;
  name: string;
  color: string;
  kind: RacerKind;
  position: number;
  time: number | null;
  bestLap: number | null;
  /** Cup points this race gave. */
  points: number;
  you: boolean;
  /** Elimination: the lap at whose end this racer went out, else null. */
  outLap: number | null;
  /** The time is core's projection (the race closed before this racer crossed): show it as about, no hundredths. */
  estimated: boolean;
}

export interface UiCup {
  /** 1-based number of the race just run, and the cup's length. */
  race: number;
  races: number;
  standings: readonly { seat: number; name: string; color: string; points: number; gained: number; position: number; you: boolean }[];
  final: boolean;
}

export interface UiFrame {
  screen: UiScreen;
  phase: Phase;
  switches: Switches;
  paused: boolean;
  /** 3, 2, 1 in the countdown, else 0. */
  countdown: number;
  huds: readonly UiHud[];
  racers: readonly UiRacer[];
  moments: readonly UiMoment[];
  lobby: UiLobby;
  results: readonly UiResult[];
  cup: UiCup | null;
  /** This game's best time on the track (switch `leaderboard`), or null. */
  best: number | null;
  /** The Challenge button may show: a challenge can be sent now. */
  canChallenge: boolean;
}

/** What `uiFrame` needs beside the `RaceView`. */
export interface UiFrameExtras {
  /** Speed unit shown on the HUD; km/h by default. */
  speedUnit?: 'kmh' | 'mph';
  /** The current track's outline, to place racers on the minimap. */
  outline?: MinimapOutline | null;
}

/* ------------------------------------------------------------------ the ui */

/** A track about to be raced, for the loading screen. */
export interface UiPlace {
  outline: MinimapOutline;
  environment: Environment;
  time: TrackTime;
  /** 1-based race of the cup and the cup's length (1 and 1 without a cup). */
  race: number;
  races: number;
  laps: number;
}

/** Reserved host corners in CSS pixels (`sdk.host.reservedCorners`), or null outside the host. */
export interface UiCorners {
  topLeft: { width: number; height: number };
  topRight: { width: number; height: number };
}

export interface Ui {
  /** Draws one frame; cheap when nothing changed. Lays the HUDs out over `frame.huds[i].rect`. */
  render(frame: UiFrame): void;
  /** A new track for the minimap (each race of a cup). */
  setTrack(outline: MinimapOutline): void;
  /** The loading screen of the place that follows (its outline, its environment's look, the title), from before a
   * track's world is built until its first frame is drawn; null hides it. */
  setLoading(place: UiPlace | null): void;
  /** The host's reserved corners; the HUD and touch controls stay out of them and inside the safe area. */
  setCorners(corners: UiCorners | null): void;
  /** A controller's move while a menu shows (core reads the pad); keyboard and pointer are the ui's own. */
  navigate(move: MenuMove, view: number): void;
  onAction(listener: (action: UiAction) => void): () => void;
  /** A new look without a reload (the lab, a creator's preview). */
  setSkin(skin: UiSkin): void;
  dispose(): void;
}

export type CreateUi = (root: HTMLElement, skin: UiSkin, options: UiOptions) => Ui;
