import { bySeat } from './ranking';
// The ui's adapter: one function from core's `RaceView` to the `UiFrame` the interface draws. Core calls it in
// `src/main.ts` once per drawn frame. No DOM. Pass the previous frame as `out` and nothing is allocated in a steady
// race: every list, row and HUD object of `out` is rewritten in place (the ui compares values, never objects).
import type { RaceView, RacerView } from '../seams/race';
import type { UiCup, UiFrame, UiFrameExtras, UiHud, UiLobby, UiMember, UiMoment, UiRacer, UiResult, UiScreen } from '../seams/ui';
import { seatColor, seatNumber } from './seat-colors';
import { words } from './strings';

const SPEED_UNIT = { kmh: 3.6, mph: 2.236936 } as const;

/** The screen from the phase and the lobby state. A friend watching a race sees the race. */
export function uiScreen(view: Pick<RaceView, 'phase' | 'lobby'>): UiScreen {
  switch (view.phase) {
    case 'podium':
      return 'podium';
    case 'finished':
      return 'results';
    case 'countdown':
    case 'racing':
      return 'race';
    default:
      return view.lobby.state === 'idle' ? 'title' : 'lobby';
  }
}

const cpuNames: string[] = [];
const numberNames: string[] = [];
/** A person's name; a signed-out person on this screen is "You"; a CPU driver is the race number on its car ("07"):
 * no invented names, the ui draws it as that car's number plate in its seat colour. */
export function racerName(racer: Pick<RacerView, 'name' | 'seat' | 'kind'>, you = false): string {
  const name = racer.name.trim();
  if (name) return name;
  if (racer.kind === 'cpu') return (cpuNames[racer.seat] ??= String(seatNumber(racer.seat)).padStart(2, '0'));
  return you ? words.you : (numberNames[racer.seat] ??= String(seatNumber(racer.seat)));
}

/** Lists of `out` keep their objects; `make` only runs when a list grows. */
function sized<T>(list: T[], n: number, make: () => T): T[] {
  while (list.length < n) list.push(make());
  list.length = n;
  return list;
}

const racerAt = (view: RaceView, seat: number) => {
  for (let i = 0; i < view.racers.length; i++) if (view.racers[i].seat === seat) return view.racers[i];
  return undefined;
};

const point = { u: 0.5, v: 0.5 };
const ahead = { u: 0.5, v: 0.5 };

const newRacer = (): UiRacer => ({ seat: 0, name: '', kind: 'cpu', carClass: 'kart', color: '', number: 0, position: 0, u: 0.5, v: 0.5, heading: 0, finished: false, present: true, out: false });
const newHud = (): UiHud => ({
  view: 0, seat: 0, rect: { x: 0, y: 0, w: 1, h: 1 }, device: 'keyboard', keys: 'all', teach: null, tags: [], position: 0, racers: 0, lap: 1, laps: 1,
  time: 0, lapTime: 0, lastLap: null, bestLap: null, speed: 0, speedNorm: 0, boost: null, boostPower: 0, driftTier: 0, driftCharge: 0,
  nitro: null, item: null, itemRolling: false, shield: false, wrongWay: false, finishTime: null,
  danger: false, out: false, watching: null, ghostGap: null,
});
const newTag = () => ({ seat: 0, x: 0, y: 0, scale: 0 });
const newMoment = (): UiMoment => ({ type: 'lap', seat: 0, value: 0 });
const newMember = (): UiMember => ({ seat: 0, name: '', color: '', ready: false, away: false, you: false });
const newResult = (): UiResult => ({ seat: 0, name: '', color: '', kind: 'cpu', position: 0, time: null, bestLap: null, points: 0, you: false, outLap: null, estimated: false });
const newStanding = () => ({ seat: 0, name: '', color: '', points: 0, gained: 0, position: 0, you: false });
const newLobby = (): UiLobby => ({ mode: 'solo', state: 'idle', members: [], ready: 0, need: 0, youReady: false, partyAvailable: false, localAvailable: false, error: '' });

export function uiFrame(view: RaceView, extras: UiFrameExtras = {}, out?: UiFrame): UiFrame {
  const { switches } = view.settings;
  const outline = extras.outline ?? null;
  const unit = SPEED_UNIT[extras.speedUnit ?? 'kmh'];
  const frame = (out ?? {
    screen: 'title', phase: 'lobby', switches, paused: false, countdown: 0, huds: [], racers: [], moments: [], lobby: newLobby(), results: [], cup: null, best: null, canChallenge: false,
  }) as { -readonly [K in keyof UiFrame]: UiFrame[K] };

  const racers = sized(frame.racers as UiRacer[], view.racers.length, newRacer);
  for (let i = 0; i < view.racers.length; i++) {
    const r = view.racers[i], o = racers[i];
    let u = 0.5, v = 0.5, heading = 0;
    if (outline) {
      outline.toMap(r.x, r.z, point);
      // One metre ahead along the nose (yaw 0 faces -Z, forward = (-sin yaw, -cos yaw)) gives the map heading.
      outline.toMap(r.x - Math.sin(r.yaw), r.z - Math.cos(r.yaw), ahead);
      u = point.u;
      v = point.v;
      heading = Math.atan2(ahead.v - point.v, ahead.u - point.u);
    }
    o.seat = r.seat;
    o.name = racerName(r, r.kind === 'player');
    o.kind = r.kind;
    o.carClass = r.carClass;
    o.color = seatColor(r.seat);
    o.number = seatNumber(r.seat);
    o.position = r.position;
    o.u = u;
    o.v = v;
    o.heading = heading;
    o.finished = r.finishTime !== null;
    o.present = r.present;
    o.out = r.out === true;
  }

  const huds = frame.huds as UiHud[];
  let count = 0;
  for (let index = 0; index < view.views.length; index++) {
    const screen = view.views[index];
    const r = racerAt(view, screen.seat);
    if (!r) continue;
    const h = sized(huds, Math.max(huds.length, count + 1), newHud)[count++];
    h.view = index;
    h.seat = screen.seat;
    h.rect.x = screen.rect.x;
    h.rect.y = screen.rect.y;
    h.rect.w = screen.rect.w;
    h.rect.h = screen.rect.h;
    h.device = screen.device;
    h.keys = screen.keys ?? 'all';
    h.teach = screen.teach;
    const tags = sized(h.tags as { seat: number; x: number; y: number; scale: number }[], screen.tags.length, newTag);
    for (let t = 0; t < screen.tags.length; t++) {
      tags[t].seat = screen.tags[t].seat;
      tags[t].x = screen.tags[t].x;
      tags[t].y = screen.tags[t].y;
      tags[t].scale = screen.tags[t].scale;
    }
    h.position = r.position;
    h.racers = view.racers.length;
    h.lap = Math.max(1, Math.min(r.lap, view.laps));
    h.laps = view.laps;
    h.time = view.time;
    h.lapTime = r.lapTime;
    h.lastLap = r.lastLap;
    h.bestLap = r.bestLap;
    h.speed = Math.round(Math.abs(r.speed) * unit);
    h.speedNorm = Math.max(0, r.speedNorm);
    h.boost = r.boost.time > 0 ? r.boost.source : null;
    h.boostPower = r.boost.time > 0 ? r.boost.power : 0;
    h.driftTier = switches.drift ? r.drift.tier : 0;
    h.driftCharge = switches.drift && r.drift.dir !== 0 ? r.drift.charge : 0;
    h.nitro = switches.nitro ? r.nitro : null;
    h.item = switches.items ? (r.item !== null && r.itemRoll <= 0 ? r.item : '') : null;
    h.itemRolling = switches.items && r.itemRoll > 0;
    h.shield = r.shield > 0;
    h.wrongWay = r.wrongWay;
    h.finishTime = r.finishTime;
    h.danger = switches.elimination && r.danger === true;
    h.out = switches.elimination && r.out === true;
    h.watching = screen.watching ?? null;
    h.ghostGap = null;
    if (switches.ghost && view.ghosts && view.lapLength > 0) {
      for (let g = 0; g < view.ghosts.length; g++) {
        const ghost = view.ghosts[g];
        if (ghost.seat !== r.seat) continue;
        // Core's own split at the same lap distance when it gives one (player time minus the ghost's, + behind).
        const exact = (ghost as typeof ghost & { ghostGap?: number | null }).ghostGap;
        if (exact === null) break; // Playback from older physics has no competitive split.
        if (typeof exact === 'number') {
          h.ghostGap = Math.round(exact * 10) / 10;
          break;
        }
        // Distance between the two on the same lap, wrapped to half a lap, over the racer's pace.
        const L = view.lapLength;
        let d = (((ghost.progress % L) + L) % L) - (((r.progress % L) + L) % L);
        if (d > L / 2) d -= L;
        else if (d < -L / 2) d += L;
        h.ghostGap = Math.round((d / Math.max(5, Math.abs(r.speed))) * 10) / 10;
      }
    }
  }
  huds.length = count;

  const moments = sized(frame.moments as UiMoment[], view.events.length, newMoment);
  for (let i = 0; i < view.events.length; i++) {
    const e = view.events[i], m = moments[i];
    m.type = e.type;
    m.seat = e.seat;
    m.value = e.value;
    m.item = e.item;
    m.other = e.other;
  }

  const lobby = frame.lobby as { -readonly [K in keyof UiLobby]: UiLobby[K] };
  lobby.mode = view.lobby.mode;
  lobby.state = view.lobby.state;
  const members = sized(lobby.members as UiMember[], view.lobby.members.length, newMember);
  for (let i = 0; i < view.lobby.members.length; i++) {
    const m = view.lobby.members[i], o = members[i];
    o.seat = m.seat;
    o.name = m.name.trim() || (m.you ? words.you : (numberNames[m.seat] ??= String(seatNumber(m.seat))));
    o.color = seatColor(m.seat);
    o.ready = m.ready;
    o.away = m.away;
    o.you = m.you;
  }
  lobby.ready = view.lobby.ready;
  lobby.need = view.lobby.need;
  lobby.youReady = view.lobby.youReady;
  lobby.partyAvailable = view.lobby.partyAvailable;
  lobby.localAvailable = view.lobby.localAvailable;
  lobby.error = view.lobby.error;

  const results = sized(frame.results as UiResult[], view.results.length, newResult);
  for (let i = 0; i < view.results.length; i++) {
    const row = view.results[i], o = results[i], you = racerAt(view, row.seat)?.kind === 'player';
    o.seat = row.seat;
    o.name = racerName(row, you);
    o.color = seatColor(row.seat);
    o.kind = row.kind;
    o.position = row.position;
    o.time = row.time;
    o.bestLap = row.bestLap;
    o.points = switches.cup ? row.points : 0;
    o.you = you;
    o.outLap = row.outLap ?? null;
    // Core flags a time projected when the race closed before this racer crossed (shown as about, no hundredths).
    o.estimated = (row as typeof row & { estimated?: boolean }).estimated === true;
  }

  if (switches.cup && view.cup) {
    const cup = (frame.cup ?? { race: 0, races: 0, final: false, standings: [] }) as { -readonly [K in keyof UiCup]: UiCup[K] };
    cup.race = view.cup.race + 1;
    cup.races = view.cup.races;
    cup.final = view.cup.final;
    const standings = sized(cup.standings as ReturnType<typeof newStanding>[], view.cup.standings.length, newStanding);
    for (let i = 0; i < view.cup.standings.length; i++) {
      const s = view.cup.standings[i], o = standings[i], r = racerAt(view, s.seat), you = r?.kind === 'player';
      const result = bySeat(results, s.seat);
      o.seat = s.seat;
      o.name = result?.name ?? (r ? racerName(r, you) : (numberNames[s.seat] ??= String(seatNumber(s.seat))));
      o.color = seatColor(s.seat);
      o.points = s.points;
      o.gained = result?.points ?? 0;
      o.position = s.position;
      o.you = you;
    }
    frame.cup = cup;
  } else frame.cup = null;

  frame.screen = uiScreen(view);
  frame.phase = view.phase;
  frame.switches = switches;
  frame.paused = view.paused;
  frame.countdown = view.countdown;
  frame.best = switches.leaderboard ? view.best : null;
  frame.canChallenge = switches.leaderboard && switches.socialPush && !!view.canChallenge;
  return frame;
}
