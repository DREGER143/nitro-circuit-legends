import { ITEMS, type Switches } from '../seams/ids';
import type { ActionSink, InputDevice } from '../seams/race';
import type { MinimapOutline } from '../seams/track';
import type { UiFrame, UiHud, UiMoment, UiSkin } from '../seams/ui';
import { css, data, el, label, visible } from './dom';
import { icon, glyph } from './icons';
import type { LapIntervals } from './timing';
import { Minimap } from './minimap';
import { integers, pairs, timingGap, words, ordinal, timeLabel } from './strings';
import { lapSplit, newestMoment, photoOpponent, priority } from './moments';
import { bySeat } from './ranking';
import { launchPrompt, teaching } from './teach';
import { lessonBinding } from './controls';
import { hitConfirmation } from './hit-confirmation';
import { touchControls } from './touch';

function segments(style: UiSkin['style']) {
  const ns = 'http://www.w3.org/2000/svg';
  const dial = document.createElementNS(ns, 'svg');
  dial.setAttribute('class', 'ru-dial');
  dial.setAttribute('viewBox', '0 0 100 100');
  const count = style === 'hover' ? 24 : style === 'motorsport' ? 20 : 12;
  const ticks = Array.from({ length: count }, (_, i) => {
    const p = document.createElementNS(ns, 'path');
    const a = ((148 + ((i + 0.5) * 244) / count) * Math.PI) / 180;
    p.setAttribute(
      'd',
      style === 'motorsport'
        ? 'M' + (3 + i * 4.9) + ' 68l-2 8'
        : 'M' +
            (50 + 36 * Math.cos(a)) +
            ' ' +
            (50 + 36 * Math.sin(a)) +
            'L' +
            (50 + 42 * Math.cos(a)) +
            ' ' +
            (50 + 42 * Math.sin(a)),
    );
    p.style.setProperty('--segment', (i * 100) / (count - 1) + '%');
    dial.append(p);
    return p;
  });
  return { dial, ticks };
}
function ribbon(parent: HTMLElement) {
  const node = el('div', 'ru-banner', parent);
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 300 80');
  svg.setAttribute('preserveAspectRatio', 'none');
  const fold = document.createElementNS(ns, 'path');
  fold.setAttribute('d', 'M6 26L52 21L56 74L5 77L18 51ZM248 21L294 26L282 51L296 77L244 74Z');
  const face = document.createElementNS(ns, 'path');
  face.setAttribute('d', 'M37 15Q148 -2 264 15L257 66Q150 50 43 66Z');
  svg.append(fold, face);
  node.append(svg);
  const contents = el('span', '', node);
  const symbol = el('i', '', contents);
  const text = el('b', '', contents);
  return { node, symbol, text };
}
const rankedPlace = Array.from({ length: 9 }, (_, i) => 'P' + i);
const totals = Array.from({ length: 10 }, (_, i) => '/' + i);
const outLaps = Array.from({ length: 10 }, (_, i) => words.outLap + ' ' + i);
const paddedTotals = Array.from({ length: 10 }, (_, i) => '/' + pairs[i]);

/** Updating the seconds or hundredths keeps the other text runs and punctuation in place. */
function raceClock(parent: HTMLElement) {
  const minutes = document.createTextNode('0'), seconds = document.createTextNode('00'), fraction = document.createTextNode('00');
  parent.append(minutes, ':', seconds, '.', fraction);
  let last = -1;
  return (time: number) => {
    const ticks = Math.floor(Math.max(0, time) * 100 + 1e-8);
    if (ticks === last) return;
    const m = Math.floor(ticks / 6000), s = Math.floor(ticks / 100) % 60, cs = ticks % 100;
    if (m !== Math.floor(last / 6000)) minutes.data = integers[m] ?? String(m);
    if (s !== Math.floor(last / 100) % 60) seconds.data = pairs[s];
    if (cs !== last % 100) fraction.data = pairs[cs];
    last = ticks;
  };
}
function itemInstruments(pane: HTMLElement) {
  const slot = el('div', 'ru-slot', pane);
  const glints = el('i', 'ru-glints', slot);
  for (let i = 0; i < 5; i++) el('i', '', glints).style.setProperty('--angle', i * 72 + 'deg');
  const window = el('div', 'ru-slot-window', slot);
  const held = el('i', 'ru-held', window);
  const reel = el('div', 'ru-reel', window);
  for (const item of [...ITEMS, ITEMS[0]]) reel.append(icon(item));
  const showHits = hitConfirmation(pane);
  const shield = el('span', 'ru-shield ru-plate', pane);
  shield.append(icon('shield'));
  shield.setAttribute('aria-label', words.shieldActive);

  let previousItem: UiHud['item'] | undefined;
  return (frame: UiFrame, h: UiHud, style: UiSkin['style'], processMoments: boolean) => {
    const motor = style === 'motorsport', hover = style === 'hover';
    const finished = h.finishTime !== null;
    visible(slot, !h.out);
    showHits(frame, h, processMoments);
    const occupied = !!h.item || h.itemRolling;
    // Retain the item artwork during its exit; a second pickup can reverse the transition.
    data(slot, 'occupied', String(occupied && !finished));
    data(slot, 'rolling', String(h.itemRolling));
    if (h.item) glyph(held, h.item);
    visible(held, !h.itemRolling);
    visible(reel, h.itemRolling);
    visible(shield, !h.out && h.shield && !finished);
    if (h.shield) data(shield, 'alone', String(!occupied));
    const landed = h.item && previousItem !== undefined && previousItem !== h.item;
    if (landed) {
      const landing = motor ? [{ translate: '-12% 0' }, { translate: '0 0' }]
        : hover ? [{ opacity: .25 }, { opacity: 1 }, { opacity: .6 }, { opacity: 1 }]
        : [{ scale: '1.24 .83' }, { scale: '.94 1.08', offset: 0.6 }, { scale: '1' }];
      held.animate(landing, { duration: motor ? 140 : 300 });
    }
    if (landed && !hover && !motor) {
      for (const star of glints.children)
        star.animate(
          [
            { opacity: 1, transform: 'rotate(var(--angle)) translateY(-1.4em) scale(.5)' },
            { opacity: 0, transform: 'rotate(var(--angle)) translateY(-3em) scale(1.1)' },
          ],
          { duration: 390, easing: 'ease-out' },
        );
    }
    previousItem = h.item;
  };
}

function cutoffWarning(position: HTMLElement) {
  const warning = el('span', 'ru-cutoff', position);
  warning.setAttribute('aria-label', 'At risk of elimination');
  warning.append(icon('knockout'));
  const meter = el('i', 'ru-cutoff-track', warning);
  const remaining = el('i', '', meter);
  const cutWords = el('b', 'ru-cut-words', warning);
  label(cutWords, "Last: pass one or you're out");
  return { warning, remaining, cutWords };
}

function watcher(pane: HTMLElement, switches: Switches) {
  const watch = el('div', 'ru-watching ru-plate', pane);
  const watchBadge = el('i', 'ru-watch-badge', watch);
  watchBadge.append(icon('watch'));
  const watchCaption = el('span', 'ru-watch-caption', watch);
  label(el('strong', '', watchCaption), words.spectating);
  const watchNext = switches.party && el('small', '', watchCaption);
  if (watchNext) label(watchNext, words.raceNext);
  const watchDisc = switches.elimination && el('i', 'ru-disc', watch);
  const watchName = switches.elimination && el('b', '', watch);
  return { watch, watchNext, watchDisc, watchName };
}

export function makeHud(pane: HTMLElement, send: ActionSink, hosted: boolean, intervals: LapIntervals, switches: Switches, switchCamera = false) {
  const stats = el('div', 'ru-stats', pane);
  const position = el('div', 'ru-position', stats);
  const num = el('span', 'ru-place-num', position);
  const tail = el('div', 'ru-suffix', position);
  const suffix = el('b', '', tail),
    total = el('small', '', tail);
  const flick = el('i', 'ru-flick', position);
  visible(flick, false);
  const cutoff = switches.elimination ? cutoffWarning(position) : undefined;
  const timing = el('div', 'ru-timing', stats);
  const laps = el('div', 'ru-laps ru-plate', timing);
  const lapChip = el('small', 'ru-lap-chip', laps);
  lapChip.append(icon('flag'), words.lap);
  const lap = el('span', '', laps),
    lapCount = el('small', 'ru-lap-count', laps);
  const lapSegments = el('i', 'ru-lap-segments', laps);
  const time = el('div', 'ru-clock ru-plate', timing);
  time.append(icon('clock'));
  const updateClock = raceClock(el('span', '', time));
  const split = el('span', 'ru-split', time);
  visible(split, false);
  const ghost = switches.ghost && el('span', 'ru-ghost-gap', time);
  if (ghost) ghost.setAttribute('aria-label', words.ghostSplit);
  if (ghost) ghost.append(icon('ghost'));
  const ghostDelta = ghost && el('b', '', ghost);
  let nextGhost = 0, shownGap = NaN;
  const tower = el('div', 'ru-tower', stats);
  const rows = Array.from({ length: 8 }, () => {
    const row = el('div', 'ru-tower-row', tower);
    const place = el('b', '', row);
    return { row, place, numeral: el('i', 'ru-tower-numeral', place), code: el('span', '', row), gap: el('small', '', row), name: '', resultTime: NaN as number | null, leader: NaN as number | null, resultGap: '' };
  });

  const news = el('div', 'ru-news ru-plate', stats);
  const newsNumber = el('i', 'ru-disc', news);
  const newsMark = el('i', '', news);
  const launchMarks = el('i', 'ru-launch-marks', news);
  const flames = Array.from({ length: 3 }, () => launchMarks.appendChild(icon('flame')));
  const newsText = el('b', '', news);
  visible(news, false);

  const updateItems = switches.items ? itemInstruments(pane) : undefined;

  const gauge = el('div', 'ru-gauge', pane);
  const body = el('div', 'ru-gauge-body', gauge);
  const readout = el('div', 'ru-readout', body);
  const speed = el('b', '', readout);
  const unit = el('small', '', readout);
  const boost = el('i', 'ru-boost', body);
  boost.append(icon('flame'), icon('flame'), icon('flame'), icon('chevrons'));
  const pips = switches.drift && el('div', 'ru-pips ru-plate', gauge);
  const sparks = pips ? Array.from({ length: 3 }, () => {
    const i = el('i', '', pips);
    i.append(icon('drift'));
    return i;
  }) : [];
  const tank = switches.nitro && el('div', 'ru-tank', gauge);
  const fuel = tank && el('i', 'ru-fuel', tank);
  if (tank) tank.append(icon('flame'));
  const cells = tank && el('div', 'ru-cells', tank);
  const nitroCells = cells ? Array.from({ length: 10 }, () => el('i', '', cells)) : [];
  let dial: ReturnType<typeof segments>;
  let dialStyle = '',
    lastTicks = -1;
  let map: Minimap | undefined;
  const notice = ribbon(pane);
  const count = el('div', 'ru-count', pane);
  const gantry = el('div', 'ru-gantry', count);
  const lights = Array.from({ length: 5 }, () => el('i', '', gantry));
  const countText = el('b', 'ru-count-text', count);
  const drawLaunch = launchPrompt(count);
  const wrong = el('div', 'ru-wrong', pane);
  const sign = el('i', '', wrong);
  sign.append(icon('uturn'), icon('chevrons'));
  label(el('b', 'ru-plate', wrong), words.wrongWay);
  const finish = el('div', 'ru-finish-place ru-plate', pane);
  const trophy = el('i', '', finish);
  trophy.append(icon('trophy'));
  const finishRank = el('b', 'ru-place-num', finish);
  const finishSuffix = el('small', '', finish);
  const photo = el('span', 'ru-photo-places', finish);
  const first = el('b', '', photo), gap = el('b', '', photo), second = el('b', '', photo);
  visible(photo, false);
  let lastPhoto = -1, photoSeat = -1;
  const teach = teaching(pane, switches.drift);
  const spectator = switches.elimination || switches.party ? watcher(pane, switches) : undefined;
  const stamp = switches.elimination && el('div', 'ru-knockout', pane);
  if (stamp) stamp.append(icon('knockout'), words.knockedOut);
  if (stamp) visible(stamp, false);
  const tagLayer = el('div', 'ru-tags', pane);
  const tags: (HTMLElement | undefined)[] = [];
  let tagMask = 0;
  let leftW = 0, leftH = 0, rightW = 0, rightH = 0;
  const tagSizes = new WeakMap<HTMLElement, ResizeObserverSize>();
  let paneWidth = 0,
    paneHeight = 0;
  let safeLeft = 0, safeTop = 0, safeRight = 0, safeBottom = 0;
  const sizes = new ResizeObserver((entries) => {
    for (const entry of entries) {
      if (entry.target === pane) {
        paneWidth = entry.contentRect.width;
        paneHeight = entry.contentRect.height;
      } else if (entry.target === tagLayer) {
        safeLeft = tagLayer.offsetLeft;
        safeTop = tagLayer.offsetTop;
        safeRight = safeLeft + entry.contentRect.width;
        safeBottom = safeTop + entry.contentRect.height;
      } else tagSizes.set(entry.target as HTMLElement, entry.borderBoxSize[0]);
    }
    if (activeHud) placeTags(activeHud);
  });
  sizes.observe(pane);
  sizes.observe(tagLayer);
  function placeTags(h: UiHud) {
    if (!h.tags.length) return;
    for (let i = 0; i < h.tags.length; i++) {
      const t = h.tags[i], tag = tags[t.seat];
      const size = tag && tagSizes.get(tag);
      if (!tag || !size || t.scale < .3) continue;
      const scale = .55 + .45 * Math.min(1, t.scale);
      const x = t.x * paneWidth,
        projectedBottom = t.y * paneHeight;
      // Keep a nearby driver's label just above the protected car area as the chase camera banks.
      const central = t.x > .31 && t.x < .69;
      const bottom = central && t.y > .49 && t.y < .70 ? .49 * paneHeight : projectedBottom;
      const half = (size.inlineSize * scale) / 2,
        top = bottom - size.blockSize * scale;
      const left = x - half,
        right = x + half;
      const outside = left < safeLeft || right > safeRight || top < safeTop || bottom > safeBottom;
      const car =
        right > 0.32 * paneWidth &&
        left < 0.68 * paneWidth &&
        bottom > 0.50 * paneHeight &&
        top < 0.95 * paneHeight;
      const corner = (left < safeLeft + leftW && top < safeTop + leftH) ||
        (right > safeRight - rightW && top < safeTop + rightH);
      const show = !outside && !car && !corner;
      css(tag, 'visibility', show ? 'visible' : 'hidden');
      if (show) {
        css(tag, '--tag-x', integers[Math.round(t.x * 1000)]);
        css(tag, '--tag-y', integers[Math.round(bottom / paneHeight * 1000)]);
        css(tag, '--tag-scale', integers[Math.round(scale * 1000)]);
      }
    }
  }
  let touch: ReturnType<typeof touchControls> | undefined;
  if (!hosted) {
    const pause = el('button', 'ru-pause ru-btn', pane);
    pause.type = 'button';
    pause.setAttribute('aria-label', words.pause);
    pause.append(icon('pause'));
    pause.onclick = () => send({ type: 'pause' });
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pop: Animation | undefined;
  let moment = '', activePriority = 0, previousBest: number | null = null;
  let previousCount = '';
  let activeHud: UiHud;
  const lapLights: HTMLElement[] = [];
  const bounds = { rev: -1, x: 0, y: 0, w: 0, h: 0, views: 0, device: '' as InputDevice | '', desktop: false };
  function clearCue() {
    clearTimeout(timer);
    pop?.cancel();
    pop = undefined;
    visible(flick, false);
    visible(split, false);
    visible(count, false);
    visible(news, false);
    visible(newsMark, true);
    visible(launchMarks, false);
    if (stamp) visible(stamp, false);
    moment = '';
    activePriority = 0;
    banners(activeHud);
  }
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  function beginCue(event: UiMoment, h: UiHud, motor: boolean, frame: UiFrame, lateArrival: boolean) {
    clearCue();
    activePriority = priority(event.type, event.seat === h.seat);
    let duration = 600;
    if (event.type === 'startBoost') {
      const tier = Math.min(3, Math.max(1, event.value));
      const payoff = ['Good start', 'Great start', 'Perfect start'][tier - 1];
      moment = words.go;
      news.setAttribute('aria-label', payoff);
      label(newsText, payoff);
      visible(newsNumber, false);
      visible(newsMark, false);
      visible(newsText, true);
      visible(launchMarks, true);
      for (let i = 0; i < flames.length; i++) flames[i].style.display = i < tier ? '' : 'none';
      visible(news, true);
      duration = 1450;
    } else if (event.type === 'eliminated') {
      if (event.seat === h.seat && !lateArrival) {
        if (stamp) visible(stamp, true);
        duration = 1300;
      } else {
        const racer = bySeat(frame.racers, event.seat);
        if (racer) {
          news.setAttribute('aria-label', words.knockedOut);
          data(newsNumber, 'plate', String(racer.kind === 'cpu'));
          label(newsNumber, pairs[racer.number]);
          css(newsNumber, '--seat', racer.color);
          glyph(newsMark, 'knockout');
          visible(newsNumber, true);
          visible(newsText, racer.kind !== 'cpu');
          if (racer.kind !== 'cpu') label(newsText, racer.name);
          visible(news, true);
          duration = 2100;
        }
      }
    } else if (event.type === 'overtake' || event.type === 'overtaken') {
      data(flick, 'gain', String(event.type === 'overtake'));
      visible(flick, true);
      const rank = motor && bounds.desktop ? rows[h.position - 1]?.place : num;
      if (rank && !reduced.matches)
        pop = rank.animate([{ scale: '1.32' }, { scale: '1' }], { duration: 330, easing: 'ease-out' });
    } else if (event.type === 'lap' && h.lastLap !== null) {
      label(split, previousBest === null ? timeLabel(h.lastLap) : lapSplit(h.lastLap, previousBest));
      data(split, 'best', String(previousBest === null || h.lastLap < previousBest));
      visible(split, true);
      if (frame.switches.ghost && previousBest !== null && h.lastLap === h.bestLap && h.lastLap < previousBest) {
        news.setAttribute('aria-label', words.newBest);
        label(newsText, words.newBest);
        glyph(newsMark, 'star');
        visible(newsNumber, false);
        visible(newsText, true);
        visible(news, true);
      }
      duration = 3000;
    } else if (event.type === 'go' || event.type === 'finalLap') {
      moment = event.type === 'go' ? words.go : words.finalLap;
      duration = event.type === 'go' ? 800 : 2200;
    }
    timer = setTimeout(clearCue, duration);
  }
  function updatePhoto(frame: UiFrame, h: UiHud) {
    const opponent = photoOpponent(frame.huds, h);
    if (opponent) {
      const delta = Math.abs(h.finishTime! - opponent.finishTime!);
      if (photoSeat !== opponent.seat || delta !== lastPhoto) {
        photoSeat = opponent.seat; lastPhoto = delta;
        label(first, rankedPlace[Math.min(h.position, opponent.position)]);
        label(second, rankedPlace[Math.max(h.position, opponent.position)]);
        label(gap, delta.toFixed(2) + words.seconds);
        visible(photo, true);
        if (!reduced.matches)
          photo.animate([{ filter: 'brightness(2.5)' }, { filter: 'brightness(1)' }], { duration: 500 });
      }
    } else if (photoSeat >= 0) {
      photoSeat = -1; lastPhoto = -1; visible(photo, false);
    }
  }
  function updateTower(frame: UiFrame, h: UiHud) {
    // Position is already ranked by the simulation; no copied or sorted grid.
    let leader: number | null = null;
    for (let i = 0; i < frame.results.length; i++) if (frame.results[i].position === 1) leader = frame.results[i].time;
    let used = 0;
    for (let i = 0; i < frame.racers.length; i++) {
      const r = frame.racers[i], entry = rows[r.position - 1];
      if (!entry) continue;
      used |= 1 << (r.position - 1);
      visible(entry.row, bounds.desktop || Math.abs(h.position - r.position) === 1);
      label(entry.numeral, r.position);
      data(entry.code, 'plate', String(r.kind === 'cpu'));
      if (r.kind === 'cpu') { entry.name = ''; label(entry.code, pairs[r.number]); }
      else if (r.name !== entry.name) { entry.name = r.name; label(entry.code, r.name); }
      let gap = intervals.gap(r.seat);
      if (r.finished) for (let j = 0; j < frame.results.length; j++) {
        const result = frame.results[j];
        if (result.seat === r.seat && result.position > 1) {
          if (result.time !== entry.resultTime || leader !== entry.leader) {
            entry.resultTime = result.time; entry.leader = leader; entry.resultGap = timingGap(result.time, leader);
          }
          gap = entry.resultGap;
          break;
        }
      }
      data(entry.row, 'out', String(r.out));
      if (r.out) {
        // A late viewer can reconstruct missed cuts: one racer leaves on each leader lap.
        const official = bySeat(frame.results, r.seat);
        const lap = official?.outLap ?? intervals.outLap(r.seat) ?? frame.racers.length - r.position + 1;
        gap = outLaps[lap];
      }
      label(entry.gap, gap);
      css(entry.row, '--seat', r.color);
      data(entry.row, 'own', String(r.seat === h.seat));
    }
    for (let i = 0; i < rows.length; i++) if (!(used & (1 << i))) visible(rows[i].row, false);
  }
  function banners(h: UiHud) {
    const finished = h.finishTime !== null;
    const message = finished ? (photoSeat < 0 ? words.finish : words.photoFinish) : moment;
    const isGo = message === words.go && !finished;
    visible(notice.node, !!message && !isGo);
    if (message && !isGo) {
      label(notice.text, message);
      glyph(notice.symbol, finished ? 'checker' : 'flag');
      data(notice.node, 'finish', String(finished));
    }
    visible(finish, finished);
    if (finished) {
      visible(trophy, photoSeat < 0);
      visible(finishRank, photoSeat < 0);
      visible(finishSuffix, photoSeat < 0);
      label(finishRank, h.position);
      data(finishRank, 'face', String(h.position));
      label(finishSuffix, ordinal(h.position));
      data(finish, 'place', String(h.position));
    }
    return isGo;
  }
  return {
    pane, bounds, lastDraw: -1, seat: -1,
    setCornerBounds(lw: number, lh: number, rw: number, rh: number) { leftW = lw; leftH = lh; rightW = rw; rightH = rh; },
    refreshLabels: () => map?.refreshLabels(),
    update(frame: UiFrame, h: UiHud, skin: UiSkin, outline: MinimapOutline | undefined, processMoments: boolean) {
      activeHud = h;
      this.seat = h.seat;
      const hover = skin.style === 'hover',
        motor = skin.style === 'motorsport';
      const digits = hover ? pairs : integers;
      data(position, 'place', integers[h.position]);
      const placeText = motor ? rankedPlace[h.position] : digits[h.position];
      label(num, placeText);
      data(num, 'face', placeText);
      label(suffix, hover || motor ? '' : ordinal(h.position));
      label(total, (hover ? paddedTotals : totals)[h.racers]);
      const shownLap = h.out ? (h.watching === null ? undefined : intervals.lap(h.watching)) : h.lap;
      visible(laps, shownLap !== undefined);
      if (shownLap !== undefined) label(lap, digits[shownLap]);
      label(lapCount, (hover ? paddedTotals : totals)[h.laps]);
      // At the line the clock stops on the racer's own finish time: the HUD and the results show one number.
      updateClock(h.finishTime ?? h.time);
      data(laps, 'final', String(shownLap === h.laps));
      if (hover) {
        while (lapLights.length > h.laps) lapLights.pop()!.remove();
        while (lapLights.length < h.laps) lapLights.push(el('i', '', lapSegments));
        for (let i = 0; i < lapLights.length; i++) data(lapLights[i], 'on', String(i < (shownLap ?? 0)));
        const lit = Math.round((h.nitro ?? 0) * nitroCells.length);
        for (let i = 0; i < nitroCells.length; i++) data(nitroCells[i], 'on', String(i < lit));
      }
      if (motor) updateTower(frame, h);
      const ownTower = motor && bounds.desktop ? rows[h.position - 1] : undefined;
      const danger = switches.elimination && h.danger && !h.out;
      data(position, 'danger', String(danger));
      if (cutoff && danger) {
        const { warning, cutWords } = cutoff;
        const first = intervals.explainsCut(h.seat);
        visible(cutWords, first);
        const anchor = first ? (bounds.desktop ? stats : pane) : ownTower?.row ?? position;
        if (warning.parentNode !== anchor) anchor.append(warning);
      }
      if (cutoff) visible(cutoff.warning, danger);
      if (cutoff && danger) css(cutoff.remaining, '--left-per-mille', integers[Math.round(intervals.warning(h.seat, h.time) * 1000)]);
      const hasGhost = h.ghostGap !== null && !h.out && h.finishTime === null;
      if (ghost) visible(ghost, hasGhost);
      if (!hasGhost) nextGhost = 0;
      else if (ghost && ghostDelta) {
        const now = performance.now();
        if (now >= nextGhost) {
          nextGhost = now + 250;
          const delta = Math.round(h.ghostGap! * 10) / 10;
          if (delta !== shownGap) {
            shownGap = delta;
            // The player's own split, as the standings sign a gap: behind the ghost is +, ahead of it is -.
            label(ghostDelta, (delta > 0 ? '+' : delta < 0 ? '−' : '') + Math.abs(delta).toFixed(1));
            data(ghost, 'sign', delta < 0 ? 'ahead' : delta > 0 ? 'behind' : 'even');
          }
        }
      }
      visible(position, !h.out);
      updateItems?.(frame, h, skin.style, processMoments);
      const starting = frame.countdown > 0;
      const finished = h.finishTime !== null;
      visible(gauge, !finished && !h.out);
      data(gauge, 'starting', String(starting));
      if (skin.style !== dialStyle) {
        dial?.dial.remove();
        dial = segments(skin.style);
        body.prepend(dial.dial);
        dialStyle = skin.style;
        lastTicks = 0;
      }
      const filled = Math.round(Math.max(0, Math.min(1, starting ? 0 : h.speedNorm)) * dial.ticks.length);
      if (filled !== lastTicks) {
        for (let i = Math.max(0, Math.min(lastTicks, filled)); i < Math.max(lastTicks, filled); i++)
          dial.ticks[i].classList.toggle('lit', i < filled);
        lastTicks = filled;
      }
      const kmh = starting ? 0 : Math.round(h.speed);
      label(speed, integers[kmh] ?? kmh);
      label(unit, hover ? words.kph : words.speedUnit);
      const source = h.boost;
      const boosting = source === 'pad' ? switches.boostPads : source === 'item' ? switches.items :
        source === 'drift' || source === 'nitro' ? switches[source] : !!source;
      data(gauge, 'boost', String(boosting));
      visible(boost, boosting);
      if (pips) visible(pips, h.driftTier > 0 || h.driftCharge > 0);
      for (let i = 0; i < sparks.length; i++) data(sparks[i], 'on', String(i < h.driftTier));
      if (tank) visible(tank, h.nitro !== null);
      if (fuel && h.nitro !== null) css(fuel, '--charge', integers[Math.round(Math.max(0, Math.min(1, h.nitro)) * 1000)]);
      if (frame.switches.minimap && frame.huds.length === 1) {
        map ??= new Minimap(pane);
        const numbered = bounds.desktop;
        map.draw(outline, skin, frame.racers, h.watching ?? h.seat, numbered);
      } else if (map) {
        map.dispose();
        map = undefined;
      }
      // A spectator can have a remote car's seat as its camera seat. A disconnected driver still owns a player car.
      const lateArrival = switches.party && frame.lobby.state === 'watching' &&
        ((h.watching !== null && h.watching !== h.seat) || bySeat(frame.racers, h.seat)?.kind !== 'player');
      if (finished && activePriority) clearCue();
      if (!finished && processMoments && frame.moments.length) {
        const event = newestMoment(frame.moments, h, activePriority, switches.elimination);
        if (event) beginCue(event, h, motor, frame, lateArrival);
        if (switches.hazards && !reduced.matches && !h.out) {
          for (const e of frame.moments) if (e.type === 'hazardHit' && e.seat === h.seat) {
            (ownTower?.numeral ?? num).animate([{ translate: '-2px' }, { translate: '2px' }, { translate: '0' }], { duration: 160 });
            break;
          }
        }
      }
      previousBest = h.bestLap;
      if (activePriority === 1) {
        glyph(flick, motor ? 'broadcastChevron' : hover ? 'hoverChevron' : 'placeChevron');
        const rank = motor && bounds.desktop ? rows[h.position - 1]?.place : position;
        if (rank && flick.parentElement !== rank) rank.append(flick);
      }
      if (finished || photoSeat >= 0) updatePhoto(frame, h);
      const go = banners(h);
      const countLabel = lateArrival ? '' : go ? words.go : frame.countdown ? String(frame.countdown) : '';
      visible(count, !!countLabel);
      drawLaunch(h, lateArrival ? 0 : frame.countdown);
      if (countLabel !== previousCount) {
        label(countText, countLabel);
        const lit = frame.countdown === 3 ? 2 : frame.countdown === 2 ? 4 : frame.countdown === 1 ? 5 : 0;
        for (let i = 0; i < lights.length; i++) data(lights[i], 'on', String(i < lit));
        data(count, 'step', countLabel);
        previousCount = countLabel;
        if (countLabel && !hover && !motor)
          count.animate(
            [
              { scale: '1.16', rotate: '-6deg' },
              { scale: '1', rotate: '0deg' },
            ],
            { duration: 300, easing: 'ease-out' },
          );
      }
      visible(wrong, !h.out && h.wrongWay && !countLabel && !moment && h.finishTime === null);
      const watching = h.out || lateArrival;
      const binding = h.teach && lessonBinding(h.teach);
      const available = binding === 'item' ? switches.items : binding === 'drift' || binding === 'nitro' ? switches[binding] : true;
      const taught = available && !watching && !countLabel && !moment && !h.wrongWay && !finished ? h.teach : null;
      teach(taught, h);
      if (spectator) {
        const { watch, watchNext, watchDisc, watchName } = spectator;
        data(watch, 'eliminated', String(h.out && !lateArrival));
        visible(watch, lateArrival || (h.out && (!stamp || stamp.hidden)));
        if (watching) {
          if (watchNext) visible(watchNext, lateArrival);
          const target = !lateArrival && h.watching !== null ? bySeat(frame.racers, h.watching) : undefined;
          if (watchDisc) visible(watchDisc, !!target);
          if (watchName) visible(watchName, !!target && target.kind !== 'cpu');
          if (target && watchDisc && watchName) {
            css(watchDisc, '--seat', target.color);
            label(watchDisc, pairs[target.number]);
            data(watchDisc, 'plate', String(target.kind === 'cpu'));
            if (target.kind !== 'cpu') label(watchName, target.name);
          }
        }
      }
      let nextMask = 0;
      for (let i = 0; i < h.tags.length; i++) {
        const t = h.tags[i];
        if (t.seat === h.seat || t.scale < .3) continue;
        let r;
        for (let j = 0; j < frame.racers.length; j++) if (frame.racers[j].seat === t.seat) { r = frame.racers[j]; break; }
        if (!r || r.out) continue;
        nextMask |= 1 << t.seat;
        let tag = tags[t.seat];
        if (!tag) {
          tag = tags[t.seat] = el('span', 'ru-tag', tagLayer);
          css(tag, 'visibility', 'hidden');
          sizes.observe(tag);
        }
        data(tag, 'plate', String(r.kind === 'cpu'));
        label(tag, r.kind === 'cpu' ? pairs[r.number] : r.name);
        css(tag, '--seat', r.color);
        visible(tag, true);
      }
      if (tagMask !== nextMask) {
        for (let i = 0; i < tags.length; i++) if (tags[i] && !(nextMask & (1 << i))) visible(tags[i]!, false);
        tagMask = nextMask;
      }
      placeTags(h);
      if (h.device === 'touch' && !watching) {
        touch ??= touchControls(pane, send, switches, switchCamera);
        touch.update(h, frame.switches, taught && binding);
      } else if (touch) {
        touch.dispose();
        touch = undefined;
      }
    },
    dispose() {
      sizes.disconnect();
      clearTimeout(timer);
      pop?.cancel();
      touch?.dispose();
      map?.dispose();
      pane.remove();
    },
  };
}
