import { SWITCHES } from '../seams/ids';
import type { CreateUi, UiCorners, UiFrame, UiPlace, UiSkin } from '../seams/ui';
import type { ActionSink, InputDevice, MenuMove } from '../seams/race';
import type { MinimapOutline } from '../seams/track';
import { el, data, css, gameImage } from './dom';
import { fontCss, fontsReady } from './fonts';
import { loadingScreen } from './loading';
import { LapIntervals } from './timing';
import { visibleRaceFrame } from './ranking';
import { makeHud } from './hud';
import { sharedMinimap } from './minimap';
import { errorPlate, makeScreen, makeTitle } from './screens';
import type { garageScreen } from './garage';
import { cursors } from './cursor';
import base from './styles/base.css';
import arcade from './styles/arcade.css';
import motorsport from './styles/motorsport.css';
import hover from './styles/hover.css';
import raceModes from './styles/race-modes.css';
import standings from './styles/standings.css';
import split from './styles/split.css';
import sheets from './styles/sheets.css';
import front from './styles/front.css';
import lobby from './styles/lobby.css';

export const createUi: CreateUi = (host, initialSkin, options) => {
  const hadHostClass = host.classList.contains('ru-host');
  host.classList.add('ru-host');
  const originalPosition = host.style.position;
  const positionHost = getComputedStyle(host).position === 'static';
  if (positionHost) host.style.position = 'relative';
  const layer = el('div', 'ru-root', host);
  const originalCursor = host.style.cursor;
  const hostCursor = host.style.getPropertyValue('--race-cursor');
  const style = document.createElement('style');
  style.textContent = [fontCss, base, arcade, motorsport, hover, standings, split, front, sheets, raceModes, lobby].join('\n');
  layer.append(style);
  const listeners = new Set<ActionSink>();
  let partyOpen = false, garageOpen = false;
  const send: ActionSink = (action) => {
    if (menu?.screen === 'title' && action.type === 'party') partyOpen = true;
    if (action.type === 'quit' || action.type === 'localParty') partyOpen = false;
    if (menu?.screen === 'party' && action.type === 'quit') {
      refresh();
      return;
    }
    if (menu?.screen === 'title' && (action.type === 'play' || action.type === 'party' || action.type === 'localParty')) {
      heroDismissed = true;
      fadeHero();
    }
    for (const listener of listeners) listener(action);
    if (partyOpen && action.type === 'party') refresh();
  };
  const intervals = new LapIntervals();
  const panes: (ReturnType<typeof makeHud> | undefined)[] = [];
  let revision = 0, drawNumber = 0, rootRevision = -1, rootDevice: InputDevice | undefined;
  function openCup() { cupOpen = true; refresh(); }
  let raceNotice: { node: HTMLElement; update: (text: string) => void } | undefined;
  let shared: ReturnType<typeof sharedMinimap> | undefined;
  let hero: HTMLElement | undefined, exitingHero: HTMLElement | undefined;
  let loading: ReturnType<typeof loadingScreen> | undefined;
  let loadingPlace: UiPlace | null = null;
  let switchMask = -1;
  let priorLeader = -1, finishedSeats = 0;
  let heroDismissed = false;
  let bootTitle: HTMLElement | undefined;
  let menu: ReturnType<typeof makeScreen> | ReturnType<typeof garageScreen> | undefined;
  let frame: UiFrame | undefined, outline: MinimapOutline | undefined;
  let skin: UiSkin,
    corners: UiCorners | null = null,
    cupOpen = false;
  let width = layer.clientWidth,
    height = layer.clientHeight;
  let alive = true;
  const coarse = matchMedia('(pointer:coarse)');
  function attributes(node: HTMLElement, w: number, h: number, device: InputDevice) {
    const phone = (coarse.matches || device === 'touch') && Math.min(w, h) <= 600;
    const forced = host.dataset.surface;
    data(
      node,
      'surface',
      forced === 'portrait' || forced === 'landscape' || forced === 'desktop'
        ? forced
        : phone
          ? h > w
            ? 'portrait'
            : 'landscape'
          : 'desktop',
    );
    data(node, 'style', skin.style);
    data(node, 'device', device);
  }
  function offsetPane(hud: ReturnType<typeof makeHud>, x: number, y: number, w: number) {
    const node = hud.pane;
    // Split-screen siblings only reserve the part of a host corner that intersects their rectangle.
    const left = Math.max(0, (corners?.topLeft.width ?? 0) - x);
    const right = Math.max(0, (corners?.topRight.width ?? 0) - (width - x - w));
    const lh = Math.max(0, (corners?.topLeft.height ?? 0) - y);
    const rh = Math.max(0, (corners?.topRight.height ?? 0) - y);
    hud.setCornerBounds(lh ? left : 0, left ? lh : 0, rh ? right : 0, right ? rh : 0);
    css(node, '--left-w', (lh ? left : 0) + 'px');
    css(node, '--left-h', (left ? lh : 0) + 'px');
    css(node, '--right-w', (rh ? right : 0) + 'px');
    css(node, '--right-h', (right ? rh : 0) + 'px');
  }
  function refresh() {
    revision++;
    if (frame) render(frame, false);
    else if (skin) attributes(layer, width, height, coarse.matches ? 'touch' : 'keyboard');
  }
  function render(input: UiFrame, processMoments = true) {
    frame = input;
    const f = visibleRaceFrame(input);
    // The adapter can reuse its frame and switch object. Compare the values before reusing mounted controls.
    let mask = 0;
    for (let i = 0; i < SWITCHES.length; i++) if (f.switches[SWITCHES[i]]) mask |= 1 << i;
    if (mask !== switchMask) {
      const firstFrame = switchMask === -1;
      switchMask = mask;
      menu?.dispose();
      menu = undefined;
      for (const hud of panes) hud?.dispose();
      panes.length = 0;
      shared?.dispose();
      shared = undefined;
      // On boot the switch-free destination can finish its exit without flashing a map during the fade.
      if (loading && (!firstFrame || loadingPlace)) {
        loading.dispose();
        loading = undefined;
        if (loadingPlace) showLoading(loadingPlace);
      }
    }
    drawNumber++;
    if (f.screen !== 'results' || !f.switches.cup || !f.cup) cupOpen = false;
    if (bootTitle) {
      bootTitle.remove();
      bootTitle = undefined;
    }
    // While the next race runs, the cup still contains the last official standings.
    if (!f.switches.cup || !f.cup || f.screen === 'title' || f.cup.race === 1) priorLeader = -1;
    else if (f.screen === 'race' && f.cup.standings.length && !f.results.length) {
      for (let i = 0; i < f.cup.standings.length; i++) {
        if (f.cup.standings[i].position === 1) { priorLeader = f.cup.standings[i].seat; break; }
      }
    }
    if (f.countdown || f.screen === 'title' || f.screen === 'lobby') finishedSeats = 0;
    if (processMoments) for (let i = 0; i < f.moments.length; i++) {
      const e = f.moments[i];
      if (e.type === 'finish') finishedSeats |= 1 << e.seat;
    }
    intervals.update(f, processMoments);
    const device = f.huds[0]?.device ?? (coarse.matches ? 'touch' : 'keyboard');
    if (device !== rootDevice || revision !== rootRevision) {
      attributes(layer, width, height, device);
      css(host, 'cursor', device === 'touch' || coarse.matches ? originalCursor : 'var(--race-cursor)');
      rootRevision = revision;
      rootDevice = device;
    }
    // The relay has accepted the whole grid during the short interval before its scheduled start.
    const gridLocked = f.switches.party && f.screen === 'race' && f.countdown > 0 && f.lobby.mode === 'online' && f.lobby.state === 'lobby';
    // Keep the driver's finish banner up until the official order arrives.
    const waitingForOrder = f.screen === 'results' && !f.results.length;
    // A cancelled or interrupted invitation can return from joining to the idle title frame.
    if (!f.switches.party || (f.screen !== 'title' && f.screen !== 'lobby')) partyOpen = false;
    const lobbyEnabled = f.lobby.mode === 'local' ? f.switches.localParty : f.switches.party;
    const destination = f.screen === 'lobby' && !lobbyEnabled ? 'title' : f.screen;
    if (f.screen !== 'title' || !f.switches.garage) garageOpen = false;
    const screen = garageOpen ? 'garage' : f.paused ? 'pause' : gridLocked ? 'lobby' : waitingForOrder ? 'race' : cupOpen ? 'cup' : partyOpen && f.screen === 'title' ? 'party' : destination;
    if (screen === 'title') {
      if (menu?.screen !== 'title') heroDismissed = false;
      if (!heroDismissed) showHero();
    } else fadeHero();
    const views = f.huds.length;
    const mapLayout = views === 2 ? (f.huds[0].rect.h === 1 ? 'side' : 'stack') : views === 3 ? 'quarter' : 'centre';
    if (screen === 'race' && f.lobby.error) {
      if (!raceNotice) {
        const node = el('div', 'ru-race-notice', layer);
        raceNotice = { node, update: errorPlate(node) };
      }
      raceNotice.update(f.lobby.error);
      data(raceNotice.node, 'dock', views === 1 && layer.dataset.surface === 'desktop' ? 'bottom' : 'top');
    } else if (raceNotice) {
      raceNotice.node.remove();
      raceNotice = undefined;
    }
    if (screen === 'race' && views > 1 && f.switches.minimap) {
      shared ??= sharedMinimap(layer, f.switches.cup);
      shared.update(f, skin, mapLayout, outline);
    } else if (shared) {
      shared.dispose();
      shared = undefined;
    }
    if (screen !== menu?.screen) {
      menu?.dispose();
      menu = undefined;
    }
    if (screen !== 'race') {
      for (let i = 0; i < panes.length; i++) panes[i]?.dispose();
      panes.length = 0;
      if (!menu) {
        if (screen === 'garage') {
          menu = options.garage!.screen(layer, skin, () => {
            garageOpen = false;
            refresh();
            layer.querySelector<HTMLButtonElement>('[data-command=garage]')?.focus({ preventScroll: true });
          });
        } else {
          menu = makeScreen(layer, screen, options, send, openCup, priorLeader, f.switches, () => {
            garageOpen = true;
            refresh();
          });
        }
      }
      menu.update(f, skin, outline, finishedSeats);
      return;
    }
    for (let i = 0; i < views; i++) {
      const h = f.huds[i];
      let hud = panes[h.view];
      if (!hud || hud.seat !== h.seat) {
        hud?.dispose();
        hud = panes[h.view] = makeHud(el('div', 'ru-pane', layer), send, options.hosted || h.view !== 0, intervals, f.switches, options.switchCamera);
      }
      hud.lastDraw = drawNumber;
      const { x, y, w, h: rh } = h.rect;
      const bounds = hud.bounds;
      const layoutChanged = bounds.rev !== revision || x !== bounds.x || y !== bounds.y ||
        bounds.w !== w || bounds.h !== rh || bounds.views !== views || bounds.device !== h.device;
      if (layoutChanged) {
        bounds.rev = revision; bounds.x = x; bounds.y = y; bounds.w = w; bounds.h = rh;
        bounds.views = views; bounds.device = h.device;
        if (views > 1) {
          data(hud.pane, 'surface', 'split');
          data(hud.pane, 'device', h.device);
          data(hud.pane, 'style', skin.style);
          data(hud.pane, 'corner', (y === 0 ? 'top' : 'bottom') + (x === 0 ? '-left' : '-right'));
          css(hud.pane, '--divider-x', w < 1 ? '1px' : '0px');
          css(hud.pane, '--divider-y', rh < 1 ? '1px' : '0px');
        } else attributes(hud.pane, width * w, height * rh, h.device);
        offsetPane(hud, width * x, height * y, width * w);
        css(hud.pane, 'left', 100 * x + '%');
        css(hud.pane, 'top', 100 * y + '%');
        css(hud.pane, 'width', 100 * w + '%');
        css(hud.pane, 'height', 100 * rh + '%');
        bounds.desktop = hud.pane.dataset.surface === 'desktop';
      }
      if (views > 1) {
        for (let j = 0; j < f.racers.length; j++) if (f.racers[j].seat === h.seat) {
          css(hud.pane, '--seat-edge', f.racers[j].color);
          break;
        }
        data(hud.pane, 'map', shared ? mapLayout : 'none');
      }
      hud.update(f, h, skin, outline, processMoments);
    }
    for (let i = 0; i < panes.length; i++) {
      const hud = panes[i];
      if (hud && hud.lastDraw !== drawNumber) { hud.dispose(); panes[i] = undefined; }
    }
  }
  function fadeHero() {
    if (!hero) return;
    const backdrop = hero;
    hero = undefined;
    exitingHero = backdrop;
    const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
    const fade = backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduced ? 0 : 600, fill: 'forwards' });
    fade.onfinish = () => {
      backdrop.remove();
      if (exitingHero === backdrop) exitingHero = undefined;
    };
  }
  function showHero() {
    const url = skin.images?.hero;
    if (!url || hero) return;
    exitingHero?.remove();
    exitingHero = undefined;
    hero = el('div', 'ru-hero');
    layer.prepend(hero);
    const backdrop = hero;
    gameImage(backdrop, 'ru-hero-image', null, loaded => {
      if (hero === backdrop) data(layer, 'backdrop', loaded ? 'hero' : 'scene');
    })(url);
  }
  function showLoading(place: UiPlace) {
    loading ??= loadingScreen(layer, options.title, frame?.switches);
    loading.show(place, skin);
  }
  function setSkin(next: UiSkin) {
    skin = next;
    layer.style.visibility = 'hidden';
    for (const [slot, color] of Object.entries(skin.colors))
      css(layer, '--' + slot.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), color);
    const pointer = cursors(next);
    css(layer, '--ru-cursor', pointer.normal);
    css(layer, '--ru-button-cursor', pointer.button);
    css(host, '--race-cursor', pointer.normal);
    data(layer, 'style', next.style);
    data(layer, 'backdrop', 'scene');
    hero?.remove();
    hero = undefined;
    bootTitle?.remove();
    bootTitle = undefined;
    if (!frame && next.images?.hero) {
      showHero();
      bootTitle = el('section', 'ru-menu', layer);
      data(bootTitle, 'screen', 'title');
      makeTitle(bootTitle, options.title)(next);
    }
    loading?.theme(next);
    refresh();
    void fontsReady(next.style).then(() => {
      if (alive && skin === next) {
        for (const hud of panes) hud?.refreshLabels();
        shared?.refreshLabels();
        menu?.refreshLabels();
        layer.style.visibility = 'visible';
        if (menu && !layer.contains(document.activeElement))
          layer
            .querySelector<HTMLButtonElement>('.ru-menu button:not([hidden]):not(:disabled)')
            ?.focus({ preventScroll: true });
      }
    });
  }
  function setCorners(next: UiCorners | null) {
    corners = next;
    for (const [prefix, corner] of [
      ['rtl', next?.topLeft],
      ['rtr', next?.topRight],
    ] as const) {
      css(layer, '--' + prefix + '-w', (corner?.width ?? 0) + 'px');
      css(layer, '--' + prefix + '-h', (corner?.height ?? 0) + 'px');
    }
    refresh();
  }
  const observer = new ResizeObserver(([entry]) => {
    width = entry.contentRect.width;
    height = entry.contentRect.height;
    refresh();
  });
  observer.observe(layer);
  const keys: Record<string, MenuMove> = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    Enter: 'confirm',
    ' ': 'confirm',
    Escape: 'back',
  };
  function keydown(e: KeyboardEvent) {
    // W is the solo throttle. Holding it from the grid also drives through the countdown.
    if (menu?.screen === 'title' && e.code === 'KeyW' && !e.repeat && !e.isComposing &&
        !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.altKey && !loadingPlace) {
      e.preventDefault();
      send({ type: 'play' });
      return;
    }
    const move = keys[e.key];
    if (!e.metaKey && !e.ctrlKey && !e.altKey && (move || e.key === 'Tab' || e.code === 'KeyP'))
      data(layer, 'navigation', 'true');
    if (!move || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    // Up is the second keyboard's join key. Core must see the press while the join screen is open.
    if (e.key === 'ArrowUp' && menu?.screen === 'lobby' && frame?.lobby.mode === 'local') return;
    if (loadingPlace) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (menu) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat || (move !== 'confirm' && move !== 'back')) menu.navigate(move);
    } else if (move === 'back' && !options.hosted && frame?.screen === 'race' && !e.repeat) {
      e.preventDefault();
      e.stopImmediatePropagation();
      send({ type: 'pause' });
    }
  }
  // The host also receives presses in the open road between HUD instruments.
  const nativeEvents = new AbortController();
  const capture = { capture: true, signal: nativeEvents.signal };
  host.addEventListener('pointerdown', () => data(layer, 'navigation', 'false'), capture);
  const prevent = (e: Event) => e.preventDefault();
  for (const event of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart', 'gesturechange'])
    host.addEventListener(event, prevent, { ...capture, passive: false });
  host.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { ...capture, passive: false });
  // Menus consume their keys before the race input listener can also steer, drift or toggle pause.
  window.addEventListener('keydown', keydown, true);
  coarse.addEventListener('change', refresh);
  setCorners(null);
  setSkin(initialSkin);
  return {
    render,
    setSkin,
    setCorners,
    setLoading(place) {
      loadingPlace = place;
      if (place) showLoading(place);
      else loading?.hide(() => {
        loading?.dispose();
        loading = undefined;
      });
    },
    setTrack(next) {
      outline = next;
      refresh();
    },
    navigate(move) {
      data(layer, 'navigation', 'true');
      if (!loadingPlace) menu?.navigate(move);
    },
    onAction(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    dispose() {
      alive = false;
      loading?.dispose();
      observer.disconnect();
      nativeEvents.abort();
      if (!hadHostClass) host.classList.remove('ru-host');
      window.removeEventListener('keydown', keydown, true);
      coarse.removeEventListener('change', refresh);
      for (const hud of panes) hud?.dispose();
      shared?.dispose();
      menu?.dispose();
      layer.remove();
      listeners.clear();
      css(host, 'cursor', originalCursor);
      css(host, '--race-cursor', hostCursor);
      if (positionHost && host.style.position === 'relative') host.style.position = originalPosition;
    },
  };
};
