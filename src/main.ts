// The track racing game: host, config, input, the fixed-step race, the party, the cup, cameras, and the parts the
// other streams make: the track's world (src/world), the cars, effects, sound and podium (src/cars, src/fx, src/audio),
// and the interface (src/ui). Every part is drawn from one `RaceView` per frame.
/// <reference types="playdrop-sdk-types" />
import type { PlaydropSDK } from 'playdrop-sdk-types';
import type { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { PHYSICS_VERSION, boardSignature, trackKey } from './seams/board-params.mjs';
import raw from '../game.config.json';
import { prepareHost, observeHost } from './host';
import { getControllerInputDevice } from './controller-input';
import { getPageAudio } from './kit/audio-lifecycle.mjs';
import { createFramePacer, FRAME_BUDGETS } from './kit3d/budget';
import { PackLoader, type PackModule } from './kit3d/packs';
import { warmUpScene } from './kit3d/warm-up';
import { modules as racersKit } from './packs/racers-kit/index';
import { modules as vehiclesKit } from './packs/vehicles-kit/index';
import { modules as trackKit } from './packs/track-kit/index';
import { CAMERAS, CAR_CLASSES, CPU_SKILLS, MAX_GRID, SPEEDS, STEERINGS, SWITCHES, SWITCHES_OFF_BY_DEFAULT, type CarClass, type CpuSkill, type Speed, type Steering, type Switches } from './seams/ids';
import { SIM_HZ, type CupView, type LobbyView, type RaceMoment, type RacerView, type RaceView, type ScreenView, type UiAction } from './seams/race';
import type { HazardPoint, Track, TrackWorld, MinimapOutline } from './seams/track';
import type { UiFrame, UiFrameExtras } from './seams/ui';
import { carSpec, createAudio, createCarView, createFx, createPodium, type CarsFrame, type RaceAudio } from './seams/cars';
import { cpuSeats, VehicleRotation } from './cars/grid';
import type { GarageChoice } from './cars/garage-choice';
import { carVariants } from './cars/specs';
import { carsFrame } from './cars/frame';
import { loadDriverAvatars } from './driver-avatars';
import { createUi } from './ui';
import { uiFrame } from './ui/frame';
import { uiSkin, type SkinConfig } from './ui/skin';
import { buildWorld, createTrackQuery, decodeTrack, minimapOutline } from './world/index';
import { hazardsAt } from './world/hazards';
import { InputHub, type InputSource } from './input/controls';
import { Teacher } from './input/teach';
import { CameraChoices } from './camera/choice';
import { ChaseCamera, CHASE, FRAMING } from './camera/chase';
import { Frame, viewRects } from './frame/frame';
import { createFrameGuard, FRAME_RATES, QUALITIES, type FrameRate, type Quality } from './frame/guard';
import { COUNTDOWN, POINTS, Race, type Entrant } from './sim/race';
import { Cup } from './sim/cup';
import { emptyWhere, trackFromQuery, type RaceTrack, type Where } from './sim/track';
import { PoseHistory, raceView, type ViewExtras } from './sim/view';
import type { Controls } from './sim/car';
import { GhostRecorder, decodeGhost, encodeGhost, ghostTimeAtDistance, loadGhost, placeGhost, saveGhost, type GhostLap } from './sim/ghost';
import { RaceParty } from './net/party';
import { RaceLink } from './net/race-link';
import { RaceFilmDirector, filmFrame, type FilmConfig } from './race-film';
import { listingPilot } from './listing-pilot';
import { createPushes, type PushSDK } from './pushes';
import { resultTimeLabel } from './ui/strings';

/** The listing's name, written in by the build (build.mjs). The catalogue itself is not bundled: its prefetch list
 * names the bundle's own files, so a game that imported it would change every time it was rebuilt. */
declare const __RACE_BOARDS__: string[];
declare const __RACE_CHALLENGE__: string | null;
declare const __LISTING_NAME__: string | undefined;

const DT = 1 / SIM_HZ;
/** Text from the host or a config: a trimmed string of bounded length, or nothing. */
const text = (v: unknown, max = 64) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
/** A whole number from a config or a query, inside its range; `fallback` for anything that is not a number. */
const whole = (v: unknown, min: number, max: number, fallback: number) => {
  const n = v == null || v === '' ? NaN : Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
};
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const query = new URLSearchParams(location.search);
/** Seconds each podium shot holds before the next. */
const SHOT = 3.2;

type Config = { game?: { title?: string }; features: Partial<Switches>; params: Record<string, unknown>; skin?: SkinConfig; levels?: { generate?: { params?: { races?: number } } } };

/** The game's config (game.config.json); a local page may override a few params for testing. */
function settings(overrides = local) {
  const c = raw as unknown as Config;
  const pick = <T extends string>(key: string, list: readonly T[], fallback: T, alias = key): T => {
    const v = (overrides && (query.get(alias) || query.get(key))) || c.params[key];
    return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : fallback;
  };
  const switches = Object.fromEntries(SWITCHES.map(s => [s, c.features[s] ?? !SWITCHES_OFF_BY_DEFAULT.includes(s)])) as Switches;
  // A local page may turn switches on or off for testing: ?on=localParty,nitro&off=items.
  if (overrides) for (const [key, value] of [['on', true], ['off', false]] as const)
    for (const id of (query.get(key) ?? '').split(',')) if ((SWITCHES as readonly string[]).includes(id)) switches[id as keyof Switches] = value;
  return {
    title: (overrides && text(query.get('title'))) || text(c.game?.title) || null,
    carClass: pick<CarClass>('carClass', CAR_CLASSES, 'kart', 'class'),
    camera: pick('camera', CAMERAS, 'chase'),
    playerVehicle: text(c.params.playerVehicle) || 'auto',
    speed: pick<Speed>('speed', SPEEDS, 'fast'),
    steering: pick<Steering>('steering', STEERINGS, 'quick'),
    cpuSkill: pick<CpuSkill>('cpuSkill', CPU_SKILLS, 'normal', 'skill'),
    laps: whole((overrides && query.get('laps')) || c.params.laps, 1, 9, 3),
    grid: whole(c.params.grid, 2, MAX_GRID, MAX_GRID),
    quality: pick<Quality>('quality', QUALITIES, 'auto'),
    // `30` draws at 30 fps on every device (phones always do); `auto` is 60 on a desktop.
    frameRate: pick<FrameRate>('frameRate', FRAME_RATES, 'auto', 'fps'),
    // A local page may try another look: ?style=arcade|motorsport|hover.
    skin: local && query.get('style') ? { ...(c.skin ?? {}), style: query.get('style') ?? undefined } : c.skin ?? {},
    switches,
  };
}

/** The generated tracks shipped with the game (assets/tracks/race-N.json), as many as the cup has. */
/** The tracks as shipped (JSON), for the leaderboard keys generate.mjs derives from them. */
const shippedTracks: unknown[] = [];
/** A key per shipped track: the exact course, for what is saved against it on this device. */
const trackKeys: string[] = [];

async function loadTracks(count: number): Promise<Track[]> {
  const tracks: Track[] = [];
  for (let i = 1; i <= count; i++) {
    let r: Response;
    try {
      r = await fetch(`assets/tracks/race-${i}.json`);
    } catch {
      break;
    }
    if (!r.ok) break;
    const json = await r.json();
    shippedTracks.push(json);
    trackKeys.push(trackKey(json));
    tracks.push(decodeTrack(json));
  }
  if (!tracks.length) throw new Error('The game has no track.');
  return tracks;
}

const loadingScreen = document.getElementById("dreger-loading");
const loadingPercent = document.getElementById("dreger-percent");
const loadingFill = document.getElementById("dreger-fill");
function setGameLoading(value: number) {
  const progress = Math.max(1, Math.min(100, Math.round(value)));
  if (loadingPercent) loadingPercent.textContent = `${progress}%`;
  if (loadingFill) loadingFill.style.width = `${progress}%`;
  if (progress === 100 && loadingScreen) {
    setTimeout(() => loadingScreen.remove(), 450);
  }
}
setGameLoading(1);

void (async () => {
  const sdk: PlaydropSDK | null = await prepareHost().catch(() => null);
  setGameLoading(10);
  const cfg = settings();
  let hostPaused = false;
  const pageAudio = getPageAudio();
  let audio: RaceAudio | null = null;
  const host = observeHost(sdk, s => {
    hostPaused = s.paused || s.phase !== 'play';
    if (hostPaused) {
      input.clear();
      audio?.pause();
    } else audio?.resume();
    void pageAudio.setHostMuted(!s.audioAllowed);
  });
  hostPaused = host.state.paused || host.state.phase !== 'play';
  void pageAudio.setHostMuted(!host.state.audioAllowed);
  const pads = getControllerInputDevice(sdk?.device);
  void pads?.enableControllerInput().catch(() => {});
  const input = new InputHub(pads, !sdk, 1);
  const cameraChoices = cfg.camera === 'both' ? new CameraChoices() : null;
  input.nitroOn = cfg.switches.nitro;
  input.steering = cfg.steering;
  const teachers: Teacher[] = [];

  // The frame first: the renderer, then the one material set before any other material.
  const container = document.getElementById('viewport')!;
  let frame: Frame;
  try {
    frame = await Frame.create(container, cfg.quality);
    setGameLoading(35);
  } catch (e) {
    document.body.insertAdjacentHTML('beforeend', `<p style="position:fixed;inset:40% 0;text-align:center;color:#fff;font:600 20px system-ui">This browser cannot draw the race.</p>`);
    throw e;
  }
  const { scene, materials } = frame;
  const tier = frame.tier;
  const vehicleModules = { ...racersKit, ...vehiclesKit } as unknown as Record<string, PackModule>;
  const createVehicleLoader = () => new PackLoader(materials, vehicleModules);
  const packs = new PackLoader(materials, { ...vehicleModules, ...trackKit });
  const tracks = await loadTracks(whole((raw as unknown as Config).levels?.generate?.params?.races, 1, 5, 3));
  setGameLoading(50);
  const queries = tracks.map(t => trackFromQuery(t, createTrackQuery(t)));
  const outlines: MinimapOutline[] = tracks.map(t => minimapOutline(t));
  let trackIndex = 0;
  const races = cfg.switches.cup ? whole((local && query.get('races')) || (raw as unknown as Config).levels?.generate?.params?.races, 1, tracks.length, tracks.length) : 1;
  let cupRace = 0;
  const uiRoot = document.createElement('div');
  uiRoot.id = 'race-ui';
  uiRoot.style.cssText = 'position:absolute;inset:0;';
  document.getElementById('game-frame')?.append(uiRoot);
  for (const id of ['hud', 'menu', 'rotate']) document.getElementById(id)?.remove();
  // The game's name: the host's, else the config's, else the listing's own (catalogue.json), never an invented one.
  const listed = typeof __LISTING_NAME__ === 'string' ? text(__LISTING_NAME__) : '';
  const title = text((sdk as unknown as { app?: { displayName?: unknown } } | null)?.app?.displayName) || cfg.title || listed || null;
  // The three pushes at the race results (switches reviewPush, socialPush, monetizationPush; src/pushes.ts).
  const anyPush = cfg.switches.reviewPush || cfg.switches.socialPush || cfg.switches.monetizationPush;
  /** The race whose results are the pushes' break now, or null. */
  let pushRace: Race | null = null;
  /** The race started with a turbo start: unranked (no leaderboard time, no ghost lap). */
  let turboRace: Race | null = null;
  const pushes = createPushes({
    features: { reviewPush: cfg.switches.reviewPush, socialPush: cfg.switches.socialPush, monetizationPush: cfg.switches.monetizationPush },
    sdk: () => sdk as unknown as PushSDK | null,
    gameId: listed || 'track-racing',
    playable: () => !hostPaused,
    atBreak: () => pushRace !== null && pushRace === race,
  });
  /** Race friends from the results: the online party, when this game has one and the host can open it. */
  const canInvite = () => !!sdk && !!party && party.available && !online();
  const garage = cfg.switches.garage ? (await import('./garage')).createGarage(cfg.carClass, cfg.playerVehicle, frame,
    () => ({ materials, loader: packs, createVehicleLoader, avatars, tier }), () => rotation.nextPlayer(cfg.switches.cup)) : undefined;
  const ui = createUi(uiRoot, uiSkin(cfg.skin), { title: title || null, hosted: !!sdk, switchCamera: !!cameraChoices, garage,
    offers: anyPush ? { list: () => pushes.offers(canInvite()), note: () => pushes.note } : undefined });
  /** Music (switch `music`): the bed of this skin's style; the style and the switch are fixed for a page. */
  const music = { style: uiSkin(cfg.skin).style, on: cfg.switches.music };
  ui.setCorners(sdk?.host?.reservedCorners ?? null);
  sdk?.host?.onReservedCornersChange?.(c => ui.setCorners(c ?? null));
  ui.setTrack(outlines[0]);

  // Between courses, draw the destination one frame before building the new world.
  let loadingWorld = false;
  let rebuild: 'present' | 'build' | null = null;
  function showDestination(i: number) {
    const { environment, time } = tracks[i].data;
    ui.setLoading({ outline: outlines[i], environment, time, race: cupRace + 1, races, laps: cfg.laps });
    loadingWorld = true;
  }
  // The trackside: the game's title on the start banner, and the skin's logo and billboard images when they load.
  const branding: { title?: string; logo?: CanvasImageSource; billboard?: CanvasImageSource } = title ? { title } : {};
  const brand = () => { if (branding.title || branding.logo || branding.billboard) world.setBranding(branding); };
  /** Split screen draws each view at the phone tier's detail. */
  let worldBudget = frame.budget;
  let world: TrackWorld = buildWorld(tracks[0], { scene, materials, packs, budget: worldBudget });
  setGameLoading(65);
  world.setFeatures(cfg.switches);
  /**
   * The frame guard (frame/guard.ts): on a device that cannot draw the full budget in time it lowers the buffer, then
   * the shadow map, then (on a 60 fps desktop) the frame rate, and tries the step above again after on-time frames.
   * A local page may start it on another step to look at it: ?detailStep=0..5.
   */
  const guard = createFrameGuard({ fps: tier === 'mobile' || cfg.frameRate === '30' ? 30 : 60, quality: cfg.quality,
    ...(local && query.get('detailStep') ? { level: whole(query.get('detailStep'), 0, 5, 0) } : {}) });
  /** The sun's shadow map at the guard's share of the world budget's size (after each world build and each step). */
  const fitShadow = () => {
    const size = Math.max(256, Math.round(worldBudget.shadowMapSize * guard.step.shadow));
    const map = world.lights.sun.shadow.mapSize;
    if (map.x !== size || map.y !== size) map.set(size, size);
  };
  const applyGuard = () => {
    frame.setRenderScale(guard.step.scale);
    fitShadow();
    container.dataset.detailStep = String(guard.level);
  };
  applyGuard();
  brand();
  for (const slot of ['logo', 'billboard'] as const) {
    const url = uiSkin(cfg.skin).images?.[slot];
    if (!url) continue;
    const img = new Image();
    img.onload = () => { branding[slot] = img; brand(); };
    img.src = url;
  }

  const me = sdk?.me;
  const myAvatar = text(me?.selectedProfileAssetRef, 256) || undefined;
  let avatars = await loadDriverAvatars(sdk, [{ seat: 0, avatar: myAvatar ?? null }]);
  setGameLoading(80);
  /** The racers, their effects and the podium, at a tier: split screen draws each view at the phone tier's detail. */
  const makeViews = (t: 'desktop' | 'mobile') => {
    const c = createCarView({ parent: scene, materials, loader: packs, createVehicleLoader, avatars, tier: t });
    return { tier: t, cars: c, fx: createFx({ parent: scene, materials, tier: t, cars: c, loader: packs, items: cfg.switches.items }), podium: createPodium({ parent: scene, materials, loader: packs, avatars, tier: t, cars: c, grid: tracks[0].data.grid }) };
  };
  let views3 = makeViews(tier);
  let { cars, fx, podium } = views3;
  /** The podium's place and the effects' light and place, for the track on now (each new track and new views). */
  const dressViews = () => {
    const d = tracks[trackIndex].data;
    podium.place(d.grid);
    fx.setTime(d.time);
    fx.setEnvironment?.(d.environment);
  };
  dressViews();
  const viewsAt = (t: 'desktop' | 'mobile') => {
    if (views3.tier === t) return;
    views3.podium.dispose();
    views3.fx.dispose();
    views3.cars.dispose();
    views3 = makeViews(t);
    ({ cars, fx, podium } = views3);
    dressViews();
  };


  // Sound starts with the first press (browsers need a gesture).
  const unlock = async (e: Event) => {
    await pageAudio.unlock(e).catch(() => {});
    if (!audio && pageAudio.context && pageAudio.preMuteBus) audio = createAudio({ context: pageAudio.context, output: pageAudio.preMuteBus, tier, music });
  };
  for (const type of ['pointerdown', 'keydown', 'touchend']) addEventListener(type, unlock, { capture: true, passive: true });

  const party = cfg.switches.party ? new RaceParty(sdk, query, Math.min(4, cfg.grid), garage?.store) : null;
  let link: RaceLink | null = null;
  let race: Race;
  let started = false;
  let carsView: CarsFrame | undefined;
  const hist = new PoseHistory();
  let cams: ChaseCamera[] = [];
  let paused = false;
  let acc = 0;
  /** The film's share of the same accumulator (race-film's filmFrame steps the director from it). */
  const filmClock = { acc: 0 };
  let pending: RaceMoment[] = [];
  let mySeat: number | null = 0;
  const controls = new Map<number, Controls>();
  let views = 1;
  /** Local party (split screen): the join screen is open, and the players who joined (one source each). */
  let localLobby = false;
  let localSources: InputSource[] = [];
  /** In a party and connected to it. A lost connection is not online: the race carries on here (`dropLink`). */
  const online = () => !!party && party.mode === 'online' && party.state !== 'error' && !offline;
  /** This page left the party's race after a lost connection (`dropLink`); the party's next round brings it back. */
  let offline = false;
  /** A line for the player that is not the party's (a challenge that could not be sent); cleared by the next race. */
  let notice = '';
  // The cup: points by seat over the races, the race being run, the podium after the last.
  const cup = new Cup(races, POINTS);
  /** The race already recorded in the cup (Next records it once). */
  let folded: Race | null = null;
  let onPodium = false;
  let podiumTime = 0;

  const soloLobby: LobbyView = { mode: 'solo', state: 'idle', members: [], ready: 0, need: 0, youReady: false, partyAvailable: false, localAvailable: cfg.switches.localParty, error: '' };
  const splitLobby: LobbyView = { ...soloLobby, mode: 'local', members: [], localAvailable: true };
  const lobby = (): LobbyView => {
    if (online()) {
      const v = party!.lobbyView();
      v.error ||= notice;
      return v;
    }
    if (localLobby || localSources.length) {
      splitLobby.error = notice;
      splitLobby.state = localLobby ? 'lobby' : 'racing';
      splitLobby.need = localSources.length;
      for (let i = splitLobby.members.length; i < localSources.length; i++) {
        splitLobby.members[i] = { seat: i, name: 'P' + (i + 1), ready: true, away: false, leader: i === 0, you: true };
      }
      splitLobby.members.length = localSources.length;
      return splitLobby;
    }
    // Alone: one object, filled in place each frame.
    // A party lost mid-race: the race is this page's own, and the lobby says so (the interface offers Rejoin).
    soloLobby.state = party && party.mode === 'online' && party.state === 'error' ? 'error' : started ? 'racing' : 'idle';
    soloLobby.partyAvailable = !!party && party.available;
    soloLobby.error = party?.error || notice;
    return soloLobby;
  };

  // Leaderboard (switch `leaderboard`): one board per track, keyed as generate.mjs declares it; a finish submits the
  // time, an improved best on a challenge posts it, and the results' Challenge sends it to friends. Off: no SDK call.
  const saved = settings(false);
  const sameRules = cfg.laps === saved.laps && cfg.carClass === saved.carClass && cfg.speed === saved.speed && cfg.steering === saved.steering &&
    cfg.cpuSkill === saved.cpuSkill && (['cup', 'rivals', 'drift', 'boostPads', 'items', 'nitro', 'elimination',
      'hazards', 'assist'] as const).every(id => cfg.switches[id] === saved.switches[id]);
  const boards = __RACE_CHALLENGE__ && cfg.switches.leaderboard && saved.switches.leaderboard && sameRules ? sdk?.leaderboards : null;
  const boardKeys: string[] = [];
  const legacyBoardKeys: string[][] = [];
  let best: number | null = null;
  let bestRequest = 0;
  let submitted: Race | null = null;
  let playerStartedRace = false;
  if (boards) {
    const c = raw as unknown as Config;
    const keyOf = async (signature: string) => {
      const bytes = new TextEncoder().encode(signature);
      const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
      return 'race_' + hash.slice(0, 32);
    };
    for (const t of shippedTracks) {
      const key = await keyOf(boardSignature(t, c));
      boardKeys.push(__RACE_BOARDS__.includes(key) ? key : '');
      if (cfg.switches.ghost && sdk?.host?.challenge?.leaderboard)
        legacyBoardKeys.push(await Promise.all([boardSignature(t, c, true), boardSignature(t, c, false, 3)].map(keyOf)));
    }
  }
  /** The host sends a challenge on one board only, the first track's (generate.mjs declares it): a challenge can
   * be sent from that track, when the host can send one. */
  const canChallenge = () => cfg.switches.socialPush && playerStartedRace && !!boards && !!boardKeys[trackIndex] && boardKeys[trackIndex] === __RACE_CHALLENGE__ && (!sdk?.host?.challenge || sdk.host.challenge.leaderboard === boardKeys[trackIndex]) && !!sdk?.social?.canSendChallenge?.();
  const sendChallenge = (options: ReturnType<typeof challengeOptions>) => {
    void sdk!.social.sendChallenge(options).catch(() => { notice = 'The challenge could not be sent.'; });
  };
  const submitTime = () => {
    const key = boardKeys[trackIndex];
    const time = mySeat !== null ? race.car(mySeat)?.finishTime : null;
    if (!playerStartedRace || !boards || !key || submitted === race || time == null || race === turboRace) return;
    submitted = race;

    // What the reply is about, taken now: by the time it comes the cup may be on its next track.
    const request = ++bestRequest, reply = canChallenge() && sdk?.host?.challenge?.leaderboard === key, options = challengeOptions();
    const recordBest = (score: number | null | undefined) => {
      if (request === bestRequest && score != null) best = Math.min(best ?? Infinity, score / 1000);
    };
    void boards.get(key).then(r => recordBest(r.leaderboard.player?.bestScore)).catch(() => {});
    void boards.submitScore(key, Math.round(time * 1000)).then(r => {
      recordBest(r.bestScore);
      if (request === bestRequest && r.improved && reply) sendChallenge(options);
    }).catch(() => {});
  };

  // The cup's table changes only when a race closes or the cup moves on: computed then, not every frame.
  let cupCache: CupView | null = null, cupKey = -1, cupGeneration = -1;
  const cupView = (): CupView | null => {
    if (!cfg.switches.cup) return null;
    link?.sealCup();
    const key = 4 * cupRace + 2 * Number(race.closed) + Number(folded === race);
    if (key !== cupKey || generation !== cupGeneration || !cupCache) {
      cupGeneration = generation;
      cupKey = key;
      const scored = link ? !!link.cupOut?.rounds[cupRace] : folded !== race;
      cupCache = cup.view(cupRace, race.closed && scored, race.results);
    }
    return cupCache;
  };

  function setTrack(i: number, force = false) {
    if (i === trackIndex && !force) return;
    trackIndex = i;
    showDestination(i);
    rebuild = 'present';
    dressViews();
    ui.setTrack(outlines[i]);
  }

  /** Each person's assist level (the `assist` switch's guide, sim/assist.ts), carried from race to race this session. */
  const assistLevels: Record<string, number> = {};
  /** People the round was announced with (a party's race), for the race being made. */
  let starters: readonly number[] = [];
  const variants = carVariants(cfg.carClass);
  const rotation = new VehicleRotation(variants, cfg.playerVehicle);
  const previewGrid = rotation.grid(0, 0);
  const partyVehicle = (seat: number) => seat % variants.length;
  function partyBody(seat: number, finish?: GarageChoice) {
    const body = finish?.variant ?? garage?.store.lockedVariant;
    const variant = body ? variants.indexOf(body) : partyVehicle(seat);
    return { variant, ...(finish && { finish }) };
  }

  function makeRace(entrants: Entrant[], seed: number, runsCpu: boolean, vehicleAt: (seat: number) => number, at = trackIndex) {
    // Carried from a race that was driven: the grid behind the title, or a race restarted in its first seconds,
    // says nothing about anyone.
    if (race && race.time > 8) for (const e of race.entrants) if (e.owner !== 'cpu' && race.owns(e.seat)) assistLevels[e.id] = race.car(e.seat).assistLevel;
    if (cfg.switches.rivals) for (const seat of cpuSeats(cfg.grid, entrants.map(e => e.seat), starters)) {
      entrants.push({ seat, id: 'cpu-' + seat, name: '', owner: 'cpu', variant: vehicleAt(seat), view: -1 });
    }
    entrants.sort((a, b) => a.seat - b.seat);
    const track = tracks[at];
    return new Race({ hazardsAt: cfg.switches.hazards && track.data.hazards?.length
      ? (time, out) => hazardsAt(track, time, out as HazardPoint[]).length : undefined,
      track: queries[at], carClass: cfg.carClass, speed: cfg.speed, steering: cfg.steering, cpuSkill: cfg.cpuSkill, laps: cfg.laps, switches: cfg.switches, entrants, seed, runsCpu, assistLevels, starters });
  }

  /** Every race start and restart; the gates count them (`generation`). */
  let generation = 0;
  function showRace(next: Race) {
    generation++;
    race = next;
    hist.save(race.cars);
    cams = Array.from({ length: views }, (_, i) => {
      const e = race.entrants.find(x => x.view === i) ?? race.entrants[0];
      return new ChaseCamera({ ...carSpec(cfg.carClass, e.variant).chase, fov: CHASE[cfg.carClass].fov, ...FRAMING[cfg.carClass] });
    });
    cams.forEach(c => c.startIntro());
    // Keep each local seat's lessons through restarts and changes in split-screen size.
    for (let i = 0; i < views; i++) {
      (teachers[i] ??= new Teacher()).setCorners(tracks[trackIndex].data.corners);
    }
    paused = false;
    acc = 0;
    pending = [];
    notice = '';
    carsView = undefined;
    if (onPodium) podium.hide();
    onPodium = false;
    best = null;
    bestRequest++;
    cars.prepare(carsFrame(view(0)).racers);
    // Two drawn frames from now the renderer lets go of the draw records of meshes no longer in the scene (the last
    // race's cars, drivers and effects, a replaced world): frame.ts releaseDrawRecords.
    frame.release();
    loadGridSkins(race.entrants);
  }

  /** Every person's own skin on the accepted grid, loaded once per grid; the cars and the podium swap each one in
   * when it arrives (the seat's outfit until then). New views (a tier change) are built with the latest avatars.
   * An older set is never disposed while the views live: drivers keep the one they were built from. */
  let skinsFor = '';
  function loadGridSkins(entrants: readonly Entrant[]) {
    const seats = entrants.filter(e => e.avatar).map(e => ({ seat: e.seat, avatar: text(e.avatar, 256) })).filter(s => s.avatar);
    const key = seats.map(s => s.seat + ':' + s.avatar).join(',');
    if (!seats.length || key === skinsFor) return;
    skinsFor = key;
    void loadDriverAvatars(sdk, seats).then(next => {
      // Superseded while it loaded (a newer grid was asked for): never handed to the views, so released here.
      if (skinsFor !== key) return void (next as { dispose?: () => void }).dispose?.();
      avatars = next;
      views3.cars.setAvatars?.(next);
      views3.podium.setAvatars?.(next);
    }).catch(() => { /* The seats' own outfits stay. */ });
  }

  let activeGrid = partyVehicle;
  function showGrid(entrants: Entrant[], seed: number, runsCpu: boolean, vehicleAt = partyVehicle) {
    activeGrid = vehicleAt;
    showRace(makeRace(entrants, seed, runsCpu, vehicleAt));
    setupGhost();
  }

  // Ghost (switch `ghost`): one person on this screen, not online. The lap to beat is the challenge's when the game
  // was opened from a challenge on this track's board, else this device's best lap on the track.
  let ghostLap: GhostLap | null = null, ghostOwn: GhostLap | null = null, ghostFromChallenge = false;
  let recorder: GhostRecorder | null = null;
  const ghostList: RacerView[] = [];
  const NO_GHOSTS: RacerView[] = [];
  /** Saved against the exact course (its whole data: two games can share a seed and differ in their hills), the class and the speed. */
  const ghostKey = () => [trackKeys[trackIndex], cfg.carClass, cfg.speed, [cfg.switches.drift, cfg.switches.boostPads, cfg.switches.nitro, cfg.switches.items, cfg.switches.hazards].map(Number).join(''),
    ...(cfg.steering === 'quick' ? [] : [cfg.steering])].join(':');
  const competitiveGhostKey = (key: string) => key + ':v' + PHYSICS_VERSION;
  let ghostDone = false;
  function setupGhost() {
    ghostList.length = 0;
    ghostDone = false;
    recorder = null;
    ghostLap = ghostOwn = null;
    ghostFromChallenge = false;
    if (!cfg.switches.ghost || views !== 1 || online() || mySeat === null) return;
    const length = race.lapLength;
    recorder = new GhostRecorder();
    const key = ghostKey();
    const saved = loadGhost(competitiveGhostKey(key), length);
    ghostOwn = saved?.physics === PHYSICS_VERSION ? saved : null;
    const challenge = sdk?.host?.challenge;
    const legacyBoard = !!challenge?.leaderboard && legacyBoardKeys[trackIndex]?.includes(challenge.leaderboard);
    const fromChallenge = boards && challenge && (challenge.leaderboard === boardKeys[trackIndex] || legacyBoard) ? decodeGhost(challenge.payload, length) : null;
    ghostFromChallenge = !!fromChallenge && !legacyBoard && fromChallenge.physics === PHYSICS_VERSION;
    ghostLap = ghostFromChallenge ? fromChallenge : ghostOwn ?? fromChallenge ?? saved ?? loadGhost(key + ':v3', length) ?? loadGhost(key, length);
  }
  /** Each step: record the player's lap; a new best on this device is kept (and raced from the next lap on). */
  function recordGhost() {
    const car = mySeat !== null ? race.car(mySeat) : null;
    // The final lap counts too: the race may close in the step that ends it.
    if (!recorder || !car || car.out || race.phase === 'countdown' || ghostDone) return;
    const lap = recorder.step(race.time, car.lap, car.where.s, car.where.offset, race.lapLength, car.lastLap);
    // Past the finish there is no lap left to record: the last step above closed the final one.
    if (car.finishTime !== null) ghostDone = true;
    if (!lap || (ghostOwn && ghostOwn.time <= lap.time)) return;
    lap.variant = car.variant;
    ghostOwn = lap;
    saveGhost(competitiveGhostKey(ghostKey()), lap, race.lapLength);
    if (!ghostFromChallenge) ghostLap = lap;
  }
  /** The faded car: the lap to beat, from the player's own line, while the player is on that lap. */
  function ghostsOf(v: RaceView): RacerView[] {
    const me = mySeat !== null ? viewRacer(v, mySeat) : null;
    if (!ghostLap || !recorder || !me || me.finishTime !== null || v.phase !== 'racing' || me.lap < 1 || me.out) return NO_GHOSTS;
    const t = v.time - recorder.lapStartedAt(v.time);
    if (t < 0 || t > ghostLap.time) return NO_GHOSTS;
    let g = ghostList[0];
    if (!g) ghostList[0] = g = { ...me, drift: { ...me.drift, dir: 0, tier: 0, charge: 0, time: 0 }, boost: { ...me.boost, time: 0 }, item: null, itemRoll: 0, shield: 0, stun: null, stunTime: 0, grounded: true, air: 0, out: false, danger: false };
    g.lap = me.lap;
    placeGhost(g, ghostLap, t, race.setup.track);
    // The split at the same distance (not the same time): the player's lap time there minus the ghost's.
    g.ghostGap = ghostFromChallenge || ghostLap === ghostOwn
      ? me.lapTime - ghostTimeAtDistance(ghostLap, me.progress - (me.lap - 1) * v.lapLength)
      : null;
    return ghostList;
  }
  /** The challenge card carries the lap to beat when the ghost switch is on and a lap is kept; else no options. */
  const challengeOptions = () => (cfg.switches.ghost && ghostOwn ? { payload: encodeGhost(ghostOwn, race.lapLength) } : undefined);

  const soloEntrants = (variant: number): Entrant[] => [{ seat: 0, id: 'me', name: text(me?.username, 24), owner: 'local', variant, avatar: myAvatar, view: 0 }];

  /** The title grid loads before upload finalization, when the leaderboard may not exist yet. */
  function showTitleGrid() {
    showGrid(soloEntrants(previewGrid(0)), 1, true, previewGrid);
  }

  /** Two to four players on one screen: a seat, a view and a source each; CPU drivers fill the grid. */
  function startLocal(index: number) {
    link = null;
    mySeat = 0;
    localLobby = false;
    const n = localSources.length;
    views = n;
    input.assign(localSources);
    const budget = n > 1 && frame.budget.tier !== 'mobile' ? FRAME_BUDGETS.mobile : frame.budget;
    viewsAt(n > 1 ? 'mobile' : tier);
    if (budget !== worldBudget) {
      worldBudget = budget;
      setTrack(index % tracks.length, true);
    } else setTrack(index % tracks.length);
    showGrid(localSources.map((_, i) => ({ seat: i, id: 'local-' + i, name: 'P' + (i + 1), owner: 'local' as const, ...(i === 0 ? partyBody(i, garage?.store.choice) : { variant: partyVehicle(i) }), view: i })), Math.floor(Math.random() * 1e9), true);
    started = true;
  }

  /** Back to one player on everything (leaving a local party). */
  function leaveLocal() {
    localLobby = false;
    localSources = [];
    views = 1;
    input.assign(null);
    if (worldBudget !== frame.budget) {
      worldBudget = frame.budget;
      setTrack(trackIndex, true);
    }
    viewsAt(tier);
  }

  function startSolo(index: number, start: 'race' | 'cup' | 'restart' = 'race') {
    if (localSources.length) return startLocal(index);
    link = null;
    mySeat = 0;
    setTrack(index % tracks.length);
    const grid = start === 'restart' ? activeGrid : rotation.next(cfg.switches.cup, start === 'cup', garage?.store.choice?.variant);
    const entrants = soloEntrants(grid(0));
    if (garage?.store.choice) entrants[0].finish = garage.store.choice;
    // A turbo start earned or bought at the results is spent on this race, which then posts no time.
    const turbo = pushes.takeHelp();
    if (turbo) entrants[0].turbo = turbo;
    showGrid(entrants, Math.floor(Math.random() * 1e9), true, grid);
    turboRace = turbo ? race : null;
    if (turbo) recorder = null;
    started = true;
  }

  /** A party round starts at `startAt` (shared clock): everyone builds the same race from the same members. */
  function startOnline(round: number) {
    if (!party || !round) return;
    offline = false;
    // A round that starts over a split-screen session: one player on this screen again.
    if (localLobby || localSources.length || views > 1) leaveLocal();
    // The grid has `grid` seats: the lowest seats race, anyone beyond them watches (as a late arrival does).
    const racers = party.racers;
    const entrants: Entrant[] = party.members
      // The round's racers as the relay fixed them (a page that arrives mid-race builds the same grid); a member
      // who has left since is not here, and their seat goes to a CPU driver or stays empty, even if a newcomer
      // (who watches) has been given the same seat number.
      .filter(m => !m.watching && (!racers || racers.includes(m.seat)))
      .sort((a, b) => a.seat - b.seat)
      .slice(0, cfg.grid)
      .map(m => ({ seat: m.seat, id: m.id, name: m.name, owner: m.seat === party.seat ? 'local' : 'remote', ...partyBody(m.seat, party.choiceFor(m)), avatar: m.avatar, view: m.seat === party.seat ? 0 : -1 }));
    mySeat = entrants.some(e => e.owner === 'local') ? party.seat : null;
    // Nobody is racing and there are no CPU drivers (a page that arrives after the last racer left): the lobby.
    if (!entrants.length && !cfg.switches.rivals) {
      link = null;
      started = false;
      return;
    }
    if (cfg.switches.cup) {
      const upcoming = (round - 1) % races;
      if (upcoming === 0) cup.reset();
      else link?.sealCup();
      cupRace = upcoming;
      folded = null;
    }
    setTrack((round - 1) % tracks.length);
    starters = racers?.slice().sort((a, b) => a - b).slice(0, cfg.grid) ?? entrants.map(e => e.seat);
    showGrid(entrants, round * 7919 + 17, party.isAuthority);
    starters = [];
    // A seat that changed hands since the last race starts the cup from nothing (on every page, from the same roster).
    if (cfg.switches.cup) {
      if (party.isAuthority) cup.seat(race.entrants);
      // The table on screen was computed while the race was made: compute it again from the seats as they are now.
      cupKey = -1;
    }
    const made = (link = new RaceLink(race, round, mySeat, party.startAt, cfg.switches.cup ? cupRace : undefined));
    if (cfg.switches.cup) {
      made.cupOut = cup.share();
      let historyKey = '';
      made.onCup = shared => {
        if (link !== made) return;
        const key = JSON.stringify(shared);
        if (key === historyKey) return;
        historyKey = key;
        cup.restore(shared);
        cupKey = -1;
        if (onPodium) showPodium();
        else if (folded === race && shared.rounds[cupRace]) next();
      };
    }
    syncAway();
    started = true;
  }

  /** A friend whose page is hidden or dropped: their car waits where it is, out of everyone's way, until they return. */
  function syncAway() {
    if (!party || !link) return;
    for (const e of race.entrants) {
      if (e.owner !== 'remote') continue;
      const m = party.members.find(x => x.seat === e.seat);
      race.car(e.seat).away = !!m && (!!m.away || m.connected === false);
    }
  }

  /** When this page's own connection dropped mid-race (0 while connected). */
  let droppedAt = 0;

  /** The connection or the party is gone mid-race: the race carries on here, the friends' cars with CPU drivers
   * (removed when the game has none). A page that was only watching goes back to the title. */
  function dropLink() {
    if (!race.runsCpu && mySeat !== null) link?.adoptCpus(party!.now());
    link = null;
    droppedAt = 0;
    offline = true;
    // Still waiting on a dropped connection: stop waiting, so the notice shows and Party can rejoin now.
    party?.abandon();
    if (mySeat === null) return toTitle();
    for (const e of [...race.entrants]) {
      if (e.owner !== 'remote') continue;
      race.car(e.seat).away = false;
      race.handOver(e.seat);
    }
    race.runsCpu = true;
  }

  function toTitle() {
    leaveLocal();
    link = null;
    playerStartedRace = false;
    started = false;
    if (onPodium) podium.hide();
    onPodium = false;
    cupRace = 0;
    cup.reset();
    setTrack(0);
    showTitleGrid();
  }

  if (party) {
    party.frame = () => (link && link.race === race ? link.frame(party.now(), party.epoch) : null);
    party.onFrame = (seat, f, auth) => link?.receive(seat, f, auth, party.now());
    party.onRound = round => startOnline(round);
    party.onMembers = m => {
      // Back in a room after a lost connection: this page is the party's again (Ready goes to the room).
      if (offline && !link && party.state !== 'joining' && party.state !== 'error') offline = false;
      if (!link) return;
      syncAway();
      if (m.round === link.round) {
        if (party.isAuthority && !race.runsCpu) link.adoptCpus(party.now());
        race.runsCpu = party.isAuthority;
      }
      // A person who left: a CPU driver takes over their car (run by the authority).
      for (const e of [...race.entrants]) if (e.owner === 'remote' && !m.members.some(x => x.seat === e.seat)) {
        race.car(e.seat).away = false;
        race.handOver(e.seat);
      }
      // Nobody left to watch (no CPU drivers, and the last racer gone): back to the lobby.
      if (!race.entrants.length) return toTitle();
    };
  }

  /** Results' Next: the next race of the cup, or the podium after the last; the podium's Next starts a new cup. */
  function next() {
    if (onPodium || !race.closed) {
      cupRace = 0;
      cup.reset();
      startSolo(0, 'cup');
      return;
    }
    link?.sealCup();
    if (folded !== race && cfg.switches.cup && !link) cup.addRace(race.results, cupRace);
    folded = race;
    if (link && cfg.switches.cup && !link.cupOut?.rounds[cupRace]) return;
    if (cfg.switches.cup && cup.next() === 'race' && cupRace < races - 1) {
      cupRace++;
      startSolo(cupRace);
      return;
    }
    onPodium = true;
    podiumTime = 0;
    showPodium();
  }

  /** The podium for the standings as they are now (again when the official order of the last race arrives). */
  function showPodium() {
    const standings = cfg.switches.cup ? cup.standings() : null;
    const ranked = standings ? standings.map(s => ({ seat: s.seat, place: s.position })) : race.results.map(r => ({ seat: r.seat, place: r.position }));
    // A finisher can have left the grid before the spectator arrived.
    carsView = carsFrame(view(1), carsView);
    cars.prepare(carsView.racers);
    podium.show(ranked.map(r => ({ ...r, skin: carsView?.racers.find(x => x.seat === r.seat)?.skin })));
  }

  const act = (a: UiAction) => {
    // A review, ad or purchase we opened keeps the player at the results until it closes (at most 30 s).
    if (pushRace && pushes.busy && ['play', 'restart', 'next', 'quit', 'party', 'localParty', 'offer'].includes(a.type)) return;
    if (a.type === 'offer') {
      if (!pushRace || pushRace !== race) return;
      if (a.id === 'pushShare') {
        const own = race.results.find(r => r.seat === mySeat);
        if (own) void pushes.share({ title, place: own.position, time: resultTimeLabel(own.time, !!own.estimated) });
      } else if (a.id === 'pushInvite') {
        if (!canInvite()) return;
        pushes.chose();
        void party!.openParty();
      } else if (a.id === 'pushHelp') void pushes.watch();
      else if (a.id === 'pushBuy') void pushes.buy();
      return;
    }
    if (a.type === 'localParty') {
      if (!cfg.switches.localParty) return;
      localLobby = true;
      localSources = [];
      // Inside PlayDrop the host seats controllers (its local roster); a standalone page reads them itself.
      void sdk?.social?.openParty?.({ mode: 'local' }).catch(() => {});
      return;
    }
    if (a.type === 'play' || a.type === 'restart' || a.type === 'next') playerStartedRace = true;
    if (a.type === 'play' && localLobby) {
      if (localSources.length) {
        cupRace = 0;
        cup.reset();
        startLocal(0);
      }
      return;
    }
    if (a.type === 'play') {
      if (online()) party!.ready(true);
      else {
        cupRace = 0;
        cup.reset();
        startSolo(0, 'cup');
      }
    } else if (a.type === 'restart') {
      if (online()) party!.ready(true);
      else startSolo(trackIndex, 'restart');
    } else if (a.type === 'next') {
      const finalCupRace = cfg.switches.cup && race.closed && !onPodium && cupRace === races - 1;
      if (online() && !finalCupRace) party!.ready(true);
      else next();
    } else if (a.type === 'unready') party?.ready(false);
    else if (a.type === 'quit') {
      if (party && party.mode === 'online') party.leave();
      toTitle();
    } else if (a.type === 'pause') paused = started;
    else if (a.type === 'resume') paused = false;
    else if (a.type === 'party' || a.type === 'invite') void party?.openParty();
    else if (a.type === 'camera') switchCamera(a.view);
    else if (a.type === 'control') input.control(a.view, a.control, a.value);
    else if (a.type === 'challenge' && race.closed && canChallenge()) sendChallenge(challengeOptions());
  };
  ui.onAction(act);
  pushes.start();

  // Gates and the listing film reach the game only through these; an ordinary player's run has neither.
  type Capture = { readFrame?: () => Record<string, number | boolean> | null; prepare?: (scene: string) => Promise<void>; inspect?: () => unknown };
  const captureHooks = () => ((window as unknown as { __listingCapture?: Capture }).__listingCapture ??= {});
  /** `?listingMetrics=1` on a local page: one read-only snapshot per rendered race frame for perf and lifecycle gates. */
  const measure = local && query.get('listingMetrics') === '1';
  let metrics: Record<string, number | boolean> | null = null;
  if (measure) captureHooks().readFrame = () => metrics && { ...metrics };
  /** In the host's preview the listing film drives seat 0 with a CPU driver on the first grid. */
  let director: RaceFilmDirector | undefined;
  /** What the film is showing now: the interface is drawn for its title, hidden for its other takes. */
  let filmScreen: string | null = null;
  if (sdk?.host?.phase === 'preview') {
    // The film covers the whole cup: each cut's course, the title over the first grid and the final podium.
    const onScreen = (next: Race, index: number) => {
      if (race === next) return;
      if (onPodium) podium.hide();
      onPodium = false;
      setTrack(index);
      cupRace = index;
      link = null;
      mySeat = 0;
      showRace(next);
    };
    director = new RaceFilmDirector({
      config: raw as unknown as FilmConfig,
      fixedStep: DT,
      trackId: 'race-1',
      races,
      render() {
        /* The page draws the active take on its next animation frame. */
      },
      start(live, seed, index = 0) {
        const grid = rotation.grid(index, 0);
        const next = makeRace([{ seat: 0, id: 'driver', name: '', owner: 'local', variant: grid(0), view: 0 }], seed, true, grid, index);
        if (live) {
          onScreen(next, index);
          started = true;
        }
        return listingPilot(next, seed, visible => {
          const events = next.drain();
          // Keep just the current tick of the race on screen while the director fast-forwards to a shot.
          if (visible && race === next) {
            pending.length = 0;
            for (const moment of events) pending.push(moment);
          }
        });
      },
      stage(pilot, index, screen, prior) {
        filmScreen = screen;
        onScreen(pilot.race, index);
        // The title is the menu over the grid; the podium ranks the cup's points (the earlier races' and this one's).
        started = screen !== 'title';
        if (screen !== 'podium') return;
        const points = new Map(prior);
        for (const r of pilot.race.results) points.set(r.seat, (points.get(r.seat) ?? 0) + r.points);
        const last = new Map(pilot.race.results.map(r => [r.seat, r.position]));
        const ranked = [...points].sort((a, b) => b[1] - a[1] || (last.get(a[0]) ?? 99) - (last.get(b[0]) ?? 99))
          .map(([seat], i) => ({ seat, place: i + 1 }));
        onPodium = true;
        podiumTime = 0;
        podium.show(ranked.map(r => ({ ...r, skin: carsView?.racers.find(x => x.seat === r.seat)?.skin })));
      },
    });
    Object.assign(captureHooks(), {
      prepare: async (scene: string) => {
        await pageAudio.unlock().catch(() => {});
        if (!audio && pageAudio.context && pageAudio.preMuteBus) audio = createAudio({ context: pageAudio.context, output: pageAudio.preMuteBus, tier, music });
        await director!.prepare(scene);
        await new Promise(requestAnimationFrame);
      },
      inspect: () => director!.inspect(),
    });
  }
  addEventListener('resize', () => frame.resize());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      input.clear();
      audio?.pause();
      if (started && race.phase === 'racing' && !online()) paused = true;
    } else if (!hostPaused) audio?.resume();
  });

  /** CPU milliseconds of the simulation and of the frame's drawing (submission), smoothed; read on a local page. */
  const cost = { sim: 0, draw: 0, frames: 0 };
  if (local) (window as unknown as Record<string, unknown>).__CORE__ = { get race() { return race; }, get link() { return link; }, get screen() { return screen; }, get view() { return lastView; }, party, act, input, cfg, frame, cost, cars, fx };

  let screen: ScreenView[] = [];
  const NO_MOMENTS: RaceMoment[] = [];
  /** Where each view's camera stands on the track (its ground height), with the car's index as the hint. */
  const camProbes: Where[] = [];
  const groundAts: ((x: number, z: number) => number)[] = [];
  /** The chase line's clearance per view (made once): barriers sampled along it, rivals as spheres around them. */
  const clears: ((ax: number, ay: number, az: number, bx: number, by: number, bz: number) => number)[] = [];
  const clearProbe = emptyWhere();
  let clearFor: RacerView | null = null, lastView: RaceView | null = null;
  const roadAhead = { x: 0, z: 0 };
  function pastBarrier(track: RaceTrack, f: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const w = track.locate(ax + (bx - ax) * f, az + (bz - az) * f, clearProbe.index, clearProbe, ay + (by - ay) * f);
    return w.offset > w.wallRight - 0.5 || w.offset < 0.5 - w.wallLeft;
  }
  function clearLine(i: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const track = queries[trackIndex], me = clearFor;
    let t = 1;
    // Barriers: the first of six points along the line that stands past a barrier face (0.5 m inside it) ends it,
    // found to a few centimetres between that point and the last clear one (a smooth pull, no steps).
    clearProbe.index = camProbes[i]?.index ?? -1;
    for (let k = 1; k <= 6; k++) {
      if (!pastBarrier(track, k / 6, ax, ay, az, bx, by, bz)) continue;
      let lo = (k - 1) / 6, hi = k / 6;
      for (let n = 0; n < 4; n++) {
        const mid = (lo + hi) / 2;
        if (pastBarrier(track, mid, ax, ay, az, bx, by, bz)) hi = mid;
        else lo = mid;
      }
      t = lo;
      break;
    }
    // Rivals: no car body (about 1.6 m round its centre) on the line or around the view.
    const dx = bx - ax, dy = by - ay, dz = bz - az, len2 = dx * dx + dy * dy + dz * dz || 1, len = Math.sqrt(len2);
    let rival = 1;
    for (const o of lastView?.racers ?? []) {
      if (o === me || !o.present || o.out || (me && o.seat === me.seat)) continue;
      const ox = o.x - ax, oy = o.y + 0.6 - ay, oz = o.z - az;
      const f = (ox * dx + oy * dy + oz * dz) / len2;
      if (f < 0.1 || f > 1 + 2 / len) continue;
      const cf = Math.min(1, f), px = ox - dx * cf, py = oy - dy * cf, pz = oz - dz * cf;
      if (px * px + py * py + pz * pz < 1.6 * 1.6) rival = Math.min(rival, Math.max(0, f - 1.8 / len));
    }
    // The camera rises over a rival rather than zooming in on the car (its own share: `clearance`).
    cams[i].clearance.wall = t;
    cams[i].clearance.rival = rival;
    return Math.min(t, rival);
  }
  /** Fills a view's camera in place (no object per frame). */
  const setCamera = (s: ScreenView, x: number, y: number, z: number, tx: number, ty: number, tz: number, fov: number, roll: number) => {
    const c = s.camera;
    c.x = x;
    c.y = y;
    c.z = z;
    c.tx = tx;
    c.ty = ty;
    c.tz = tz;
    c.fov = fov;
    c.roll = roll;
  };
  /** The view of this frame (also used before the first frame, for the grid). */
  // The screen's views are kept from frame to frame (no garbage per frame): rebuilt only when their number or the
  // screen's shape changes, then filled in place.
  let screenKey = -1;
  const viewExtras: ViewExtras = { views: screen, events: NO_MOMENTS, lobby: soloLobby, cup: null, paused: false, best: null, canChallenge: false };
  function view(alpha: number, events: RaceMoment[] = NO_MOMENTS): RaceView {
    const key = 2 * views + Number(frame.landscape);
    if (key !== screenKey) {
      screenKey = key;
      screen = viewRects(views, frame.landscape).map(rect => ({ seat: 0, rect, camera: { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, fov: 64, roll: 0 }, device: input.device(0), teach: null, tags: [], keys: 'all' as const, watching: null }));
    }
    for (let i = 0; i < screen.length; i++) {
      const s = screen[i];
      let seat = mySeat ?? -1;
      for (const e of race.entrants) if (e.view === i && e.owner === 'local') seat = e.seat;
      if (seat < 0) for (const e of race.entrants) if (e.owner !== 'cpu') { seat = e.seat; break; }
      s.seat = Math.max(0, seat);
      s.device = input.device(i);
      s.keys = input.keyHalf(i);
      s.teach = null;
    }
    viewExtras.views = screen;
    viewExtras.events = events;
    viewExtras.lobby = lobby();
    viewExtras.cup = cupView();
    // The listing film plays in the host's preview phase, which pauses play: the film's screens are never 'paused'.
    viewExtras.paused = !director?.active && (paused || hostPaused);
    viewExtras.best = boards ? best : null;
    viewExtras.canChallenge = canChallenge();
    const v = raceView(race, alpha, hist, viewExtras);
    v.ghosts = ghostsOf(v);
    // Knocked out (elimination): the view watches the leader to the finish.
    for (const s of screen) {
      s.watching = null;
      for (const r of v.racers) if (r.seat === s.seat && r.out) s.watching = leaderOf(v);
    }
    if (!started || localLobby) v.phase = 'lobby';
    else if (onPodium) v.phase = 'podium';
    return v;
  }

  /** Steps the race: alone by the frame's time, online to the shared clock (so every page counts down together). */
  function advance(dt: number, stopped: boolean): number {
    // The listing film has its own clock: its title (no race started) and its podium (no race stepped) move too.
    if (director?.active) {
      // One function for the game and the director's test (race-film.ts): fixed ticks from the frame's time.
      filmClock.acc = acc;
      const ticks = filmFrame(director, dt, filmClock, DT, () => hist.save(race.cars));
      acc = filmClock.acc;
      for (const m of pending) if (m.type === 'recover') hist.reset(m.seat);
      return ticks;
    }
    if (!started) return 0;
    // A dropped connection is given three seconds to come back; after that the race is this page's own (the host
    // may keep trying to reconnect for a minute, and a race does not stand still for that).
    if (link && party && party.mode === 'online' && party.state === 'joining') droppedAt ||= performance.now();
    else droppedAt = 0;
    if (link && (!online() || (droppedAt && performance.now() - droppedAt > 3000))) dropLink();
    let steps = 0;
    if (online() && link) {
      const runs = party!.isAuthority;
      if (runs && !race.runsCpu) link.adoptCpus(party!.now());
      race.runsCpu = runs;
      link.apply(party!.now());
      // Only this round's own clock steps the race (a reconnecting page has none until the roster returns).
      if (party!.round === link.round && party!.startAt > 0) {
        const target = -COUNTDOWN + (party!.now() - party!.startAt) / 1000;
        steps = Math.max(0, Math.min(SIM_HZ * 2, Math.floor((target - race.time) / DT)));
        acc = Math.max(0, Math.min(DT, target - race.time - steps * DT));
      }
    } else if (!stopped && !onPodium) {
      acc += dt;
      steps = Math.min(12, Math.floor(acc / DT));
      acc -= steps * DT;
      if (steps === 12) acc = 0;
    }
    for (let i = 0; i < steps; i++) {
      hist.save(race.cars);
      if (director?.active) {
        director.step(DT);
        continue;
      }
      if (views > 1) for (const e of race.entrants) { if (e.owner === 'local' && e.view >= 0) controls.set(e.seat, input.controls(e.view)); }
      else if (mySeat !== null) controls.set(mySeat, input.controls(0));
      race.step(DT, controls);
      recordGhost();
      const batch = race.drain();
      link?.collect(batch);
      for (const m of batch) pending.push(m);
    }
    if (link) for (const m of link.takeInbox()) pending.push(m);
    // Put back on the road: no frame drawn halfway between where the car was and where it is now.
    for (const m of pending) if (m.type === 'recover') hist.reset(m.seat);
    return steps;
  }

  /** Controller rumble for a view's own car: hits, walls, landings, bursts, and a light buzz on a kerb. */
  const kerbBuzz: number[] = [];
  function shake(i: number, v: RaceView, r: RacerView, dt: number) {
    for (const e of v.events) {
      if (e.seat !== r.seat) continue;
      if (e.type === 'itemHit' || e.type === 'hazardHit') input.rumble(i, 0.9, 0.6, 320);
      else if (e.type === 'wall' && e.value > 0.12) input.rumble(i, 0.25 + 0.65 * e.value, 0.4 * e.value, 140);
      else if (e.type === 'bump') input.rumble(i, 0.2 + 0.4 * e.value, 0.5, 90);
      else if (e.type === 'landing') input.rumble(i, 0.25 + 0.6 * e.value, 0.35, 150);
      else if (e.type === 'driftBurst' || e.type === 'startBoost') input.rumble(i, 0.1, 0.45 + 0.15 * e.value, 200);
      else if (e.type === 'boostPad' || e.type === 'slipstream') input.rumble(i, 0.05, 0.5, 160);
      else if (e.type === 'lastWarning') input.rumble(i, 0.15, 0.35, 260);
      else if (e.type === 'eliminated') input.rumble(i, 1, 0.8, 500);
    }
    kerbBuzz[i] = (kerbBuzz[i] ?? 0) - dt;
    if (r.surface === 'kerb' && r.speed > 6 && kerbBuzz[i] <= 0) {
      kerbBuzz[i] = 0.12;
      input.rumble(i, 0, 0.22, 110);
    }
  }

  function leaderOf(v: RaceView) {
    let best: RacerView | null = null;
    for (const r of v.racers) if (!r.out && (!best || r.position < best.position)) best = r;
    return best ? best.seat : null;
  }

  function viewRacer(v: RaceView, seat: number) {
    for (const r of v.racers) if (r.seat === seat) return r;
    return v.racers[0];
  }

  /** Cameras of this frame: the title's slow look at the grid, the chase in a race, the podium's shots. */
  function placeCameras(v: RaceView, dt: number, stopped: boolean) {
    lastView = v;
    const g = tracks[trackIndex].data.grid;
    for (let i = 0; i < screen.length; i++) {
      const s = screen[i];
      if (onPodium) {
        const shots = podium.cameras((s.rect.w * frame.size.width) / Math.max(1, s.rect.h * frame.size.height));
        const shot = shots[Math.floor(podiumTime / SHOT) % Math.max(1, shots.length)];
        if (shot) setCamera(s, shot.position[0], shot.position[1], shot.position[2], shot.target[0], shot.target[1], shot.target[2], shot.fov, 0);
        continue;
      }
      if (!started) {
        // Beside the grid, slowly turning: the cars, the start straight and the gantry.
        const a = performance.now() / 9000;
        const front = g[0], back = g[Math.min(g.length - 1, 7)];
        const cx = (front.x + back.x) / 2, cz = (front.z + back.z) / 2;
        setCamera(s, cx + Math.cos(a) * 16, 5.5, cz + Math.sin(a) * 16, cx, 1, cz, 50, 0);
        continue;
      }
      const followed = s.watching ?? s.seat;
      const r = viewRacer(v, followed);
      for (const e of v.events) cams[i].react(e, followed);
      if (!stopped && mySeat !== null && s.watching === null) shake(i, v, r, dt);
      cams[i].aspect = (s.rect.w * frame.size.width) / Math.max(1, s.rect.h * frame.size.height);
      cams[i].lookBack = input.lookBack(i);
      const car = race.car(followed);
      const aheadY = car ? queries[trackIndex].pointAt(car.where.s + Math.max(12, Math.max(0, car.fwd) * 0.9), 0).y : r.y;
      // Where the road is about a second ahead (the camera leans its look into a bend toward it).
      if (car) {
        const p = queries[trackIndex].pointAt(car.where.s + Math.max(14, Math.max(0, car.fwd) * 1.0), car.where.offset * 0.5);
        roadAhead.x = p.x;
        roadAhead.z = p.z;
      }
      const probe = camProbes[i] ??= emptyWhere();
      if (car) probe.index = car.where.index;
      clearFor = r;
      cams[i].update(r, stopped ? 0 : dt, v.phase === 'countdown', aheadY, (groundAts[i] ??= (x: number, z: number) => queries[trackIndex].locate(x, z, camProbes[i].index, camProbes[i]).y), (clears[i] ??= (ax, ay, az, bx, by, bz) => clearLine(i, ax, ay, az, bx, by, bz)), car ? roadAhead : undefined);
      const c = cams[i];
      setCamera(s, c.x, c.y, c.z, c.tx, c.ty, c.tz, c.fov, c.roll);
      s.teach = mySeat === null ? null : teachers[i].update(v, s);
    }
  }

  // The grid behind the title, and every pipeline compiled behind the loading screen.
  setTrack(0);
  showTitleGrid();
  {
    const v = view(0);
    carsView = carsFrame(v);
    cars.update(carsView, 1 / 60);
    fx.update(carsView, 1 / 60);
    placeCameras(v, 0, true);
    frame.place(screen);
    const staged: { o: Object3D; visible: boolean }[] = [...cars.warm(), ...fx.warm()].map(o => ({ o, visible: o.visible }));
    for (const s of staged) {
      if (!s.o.parent) scene.add(s.o);
      s.o.visible = true;
    }
    fx.beforeRender(frame.camera(0), 0);
    await warmUpScene(frame.renderer, scene, frame.camera(0)).catch(() => undefined);
    setGameLoading(95);
    for (const s of staged) s.o.visible = s.visible;
    party?.loaded();
  }

  /** Made once: what each view does before it is drawn, the head lookup for name tags, the ui's extras. */
  let frameNow = 0;
  const headOf = (seat: number, out: Vector3) => cars.head(seat, out);
  const uiExtras: UiFrameExtras = { outline: null };
  let uiOut: UiFrame | undefined;
  function drivingCamera(i: number, v: RaceView) {
    const s = screen[i];
    if (!started || director?.active || onPodium || (v.phase !== 'racing' && v.phase !== 'countdown') || mySeat === null || s.watching !== null) return false;
    const r = viewRacer(v, s.seat);
    return r.kind === 'player' && r.finishTime === null;
  }
  function switchCamera(view?: number) {
    if (!cameraChoices || !lastView || paused || hostPaused) return;
    for (let i = 0; i < screen.length; i++)
      if ((view === undefined || i === view) && drivingCamera(i, lastView)) cameraChoices.toggle(i);
  }
  if (cameraChoices) input.enableCameraSwitch(switchCamera);
  const cockpitActive = (i: number, v: RaceView) => v.phase === 'racing' && drivingCamera(i, v) && !input.lookBack(i) &&
    (cfg.camera === 'cockpit' || cameraChoices?.cockpit(i));
  const beforeView = (i: number, camera: PerspectiveCamera) => {
    if (screen.length > 1) world.update(0, camera.position.x, camera.position.y, camera.position.z, camera.position.x, camera.position.z);
    // A hit shakes the view for a moment (the effects say how much); a settled spring, never a constant judder.
    const inside = cfg.camera !== 'chase' && lastView && cockpitActive(i, lastView);
    if (cfg.camera !== 'chase' && cfg.carClass === 'regular') cars.cabin(inside ? screen[i].seat : null);
    const shake = fx.feel(screen[i].seat).shake;
    if (shake > 0 && !inside) {
      camera.position.x += Math.sin(frameNow * 0.061 + i) * shake * 0.12;
      camera.position.y += Math.sin(frameNow * 0.047 + 2 * i) * shake * 0.1;
      camera.updateMatrixWorld();
    }
    fx.beforeRender(camera, screen[i].seat);
    if (onPodium) podium.beforeRender(camera);
  };
  const pacerFor = (halfRate: boolean) => createFramePacer(halfRate || tier === 'mobile' || cfg.frameRate === '30');
  let pacer = pacerFor(guard.step.halfRate);
  /** When the last frame was drawn (the guard judges the gaps). */
  let lastDrawn = -1;
  let last = performance.now();
  let rendered = false;
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    // The guard learns the screen's refresh from every callback, drawn or not.
    if (!director) guard.observe(now);
    if (!pacer.due(now)) return;
    if (rebuild === 'present') {
      rebuild = 'build';
      last = now;
      return;
    }
    if (rebuild === 'build') {
      world.dispose();
      world = buildWorld(tracks[trackIndex], { scene, materials, packs, budget: worldBudget });
      world.setFeatures(cfg.switches);
      fitShadow();
      brand();
      rebuild = null;
      last = now;
      guard.reset(now);
    }
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const menu = !started || localLobby || paused || race.closed || onPodium || (online() && (party!.state === 'lobby' || party!.state === 'joining'));
    // Join screen: a controller's A or a keyboard half's key seats a player; A again (not a join) or Play starts.
    let joinedNow = false;
    if (localLobby) for (const src of input.scanJoins(localSources)) if (localSources.length < Math.min(4, cfg.grid)) {
      localSources.push(src);
      joinedNow = true;
    }
    input.poll(dt, menu);
    if (input.takePause() && started && !race.closed && !onPodium) paused = !paused;
    const stopped = !director?.active && (paused || hostPaused);
    const t0 = performance.now();
    const ticks = advance(dt, stopped);
    // The film just cut to another course: nothing is drawn until that course's world is built (next frames), so no
    // frame shows the new race over the old world.
    if (rebuild) return;
    if (started && race.closed && !director?.active) submitTime();
    // The pushes' break: the results of a race this player drove alone on this screen, outside a party.
    const atBreak = anyPush && started && race.closed && !onPodium && !director?.active && playerStartedRace &&
      mySeat !== null && views === 1 && !localSources.length && !link && !online();
    if (atBreak && pushRace !== race) {
      pushRace = race;
      pushes.enter(race.car(mySeat!).finishTime !== null);
    } else if (!atBreak && pushRace) {
      pushRace = null;
      pushes.leave();
    }
    const t1 = performance.now();
    const alpha = Math.min(1, acc / DT);
    const v = view(alpha, pending);
    pending.length = 0;
    if (onPodium && !stopped) podiumTime += dt;
    placeCameras(v, dt, stopped);
    carsView = carsFrame(v, carsView);
    cars.update(carsView, stopped ? 0 : dt);
    fx.update(carsView, stopped ? 0 : dt);
    audio?.update(carsView, stopped ? 0 : dt);
    if (onPodium) podium.update(stopped ? 0 : dt);
    if (cfg.camera !== 'chase') for (let i = 0; i < screen.length; i++) {
      if (!cockpitActive(i, v)) continue;
      const s = screen[i];
      cars.cockpit(s.seat, s.camera, cams[i].aspect, viewRacer(v, s.seat).boost.power);
    }
    frame.place(screen);
    const focus = viewRacer(v, screen[0].watching ?? screen[0].seat);
    const cam0 = frame.camera(0).position;
    world.setRaceTime(v.time);
    world.update(dt, cam0.x, cam0.y, cam0.z, focus.x, focus.z);
    world.setStartLights(v.phase === 'countdown' ? Math.min(5, Math.max(1, Math.floor((v.time + COUNTDOWN) / (COUNTDOWN / 5)) + 1)) : v.phase === 'racing' && v.time < 1.2 ? 6 : 0);
    for (const b of v.boxes) world.setBox(b.index, b.active);
    for (let i = 0; i < screen.length; i++) frame.tags(screen[i], i, v.racers, headOf, screen[i].tags);
    const beforeDraw = performance.now();
    frameNow = now;
    if (garage?.stand) garage.stand.draw(stopped ? 0 : dt);
    else frame.render(screen, beforeView);
    if (cfg.camera !== 'chase' && cfg.carClass === 'regular') cars.cabin(null);
    // The guard judges the gap since the last drawn frame. The listing film (host preview) keeps the full budget: its
    // capture may draw slower than real time.
    if (lastDrawn >= 0 && !director) {
      const halfRate = guard.step.halfRate;
      if (guard.sample(now - lastDrawn, now)) {
        applyGuard();
        if (guard.step.halfRate !== halfRate) pacer = pacerFor(guard.step.halfRate);
      }
    }
    lastDrawn = now;
    if (loadingWorld && !rebuild) {
      ui.setLoading(null);
      loadingWorld = false;
    }
    if (measure && started) {
      const renderMs = performance.now() - beforeDraw;
      const car = race.car(screen[0].seat);
      const ahead = queries[trackIndex].pointAt(car.where.s + Math.max(10, Math.max(0, car.fwd) * 0.55), 0);
      const delta = Math.atan2(car.x - ahead.x, car.z - ahead.z) - car.yaw;
      const { info, backend, domElement } = frame.renderer;
      // One object filled in place (the heap gate reads it every frame).
      const m = (metrics ??= {});
      m.sequence = cost.frames + 1;
      m.generation = generation;
      m.trackIndex = trackIndex;
      m.time = now;
      m.ticks = ticks;
      m.simMs = t1 - t0;
      m.renderMs = renderMs;
      m.speed = car.fwd;
      m.headingError = Math.atan2(Math.sin(delta), Math.cos(delta));
      m.draws = info.render.drawCalls;
      m.triangles = info.render.triangles;
      m.geometries = info.memory.geometries;
      m.textures = info.memory.textures;
      m.webgpu = !!backend.isWebGPUBackend;
      m.width = domElement.width;
      m.height = domElement.height;
      m.detailStep = guard.level;
      m.renderScale = guard.step.scale;
      m.targetFps = guard.targetFps;
      m.shadowMap = world.lights.sun.shadow.mapSize.x;
    }
    // During a listing take the interface stays hidden (the film draws its own cards).
    // Hidden by display, not visibility: the interface's own screens set visibility on themselves and would show.
    uiRoot.style.display = director?.active && filmScreen !== 'title' ? 'none' : '';
    uiExtras.outline = outlines[trackIndex];
    if (!director?.active || filmScreen === 'title') ui.render((uiOut = uiFrame(v, uiExtras, uiOut)));
    // Controllers move through menus (the join screen included); the press that seats a player does not also press
    // the focused button.
    if (menu) for (const m of input.takeMoves()) {
      if (localLobby && joinedNow && m.move === 'confirm') continue;
      ui.navigate(m.move, m.view);
    }
    const t2 = performance.now();
    cost.sim += (t1 - t0 - cost.sim) * 0.05;
    cost.draw += (t2 - t1 - cost.draw) * 0.05;
    cost.frames++;
    // After every drawn frame: the adapter answers once per host phase (preview, then play), not once per page.
    host.rendered();
    if (!rendered) {
      rendered = true;
      setGameLoading(100);
      sdk?.host?.setLoadingState?.({ status: 'ready' });
    }
  };
  requestAnimationFrame(loop);
})();
