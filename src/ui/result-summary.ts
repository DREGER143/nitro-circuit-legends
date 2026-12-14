import type { UiFrame, UiResult, UiSkin } from '../seams/ui';
import { css, data, el, label, visible } from './dom';
import { icon, type Glyph } from './icons';
import { resultKind } from './ranking';
import { seatNumber } from './seat-colors';
import { integers, ordinal, pairs, resultTimeLabel, words } from './strings';

function metric(parent: HTMLElement, caption: string, symbol: Glyph) {
  const node = el('div', 'ru-result-metric', parent);
  const title = el('small', '', node);
  title.append(icon(symbol));
  label(title, caption);
  const value = el('b', '', node);
  let last: number | null | undefined, lastOut: number | null | undefined, wasEstimated = false;
  return {
    node,
    update(seconds: number | null, out: number | null = null, estimated = false) {
      if (seconds === last && out === lastOut && estimated === wasEstimated) return;
      last = seconds;
      wasEstimated = estimated;
      if (out !== lastOut) label(title, out === null ? caption : words.knockedOut);
      lastOut = out;
      label(value, out === null ? resultTimeLabel(seconds, estimated) : words.outLap + ' ' + out);
    },
  };
}

/** Cup points may span several tracks. This clock belongs to the race just completed. */
export function lastRaceClock(parent: HTMLElement) {
  const chip = el('span', 'ru-last-race', parent);
  chip.setAttribute('aria-label', 'Last race time');
  chip.append(icon('clock'));
  const value = el('b', '', chip);
  let last: number | null | undefined, wasEstimated = false;
  return (result?: UiResult) => {
    visible(chip, result?.time != null && result.outLap === null);
    if (!result || (result.time === last && result.estimated === wasEstimated)) return;
    last = result.time;
    wasEstimated = result.estimated;
    label(value, resultTimeLabel(last, wasEstimated));
  };
}

export function localResult(f: UiFrame) {
  const seat = f.huds[0]?.seat;
  return f.results.find(r => r.you && (seat === undefined || r.seat === seat));
}

/** The ceremony ranks by the cup, but the clock always belongs to the race just driven. */
export function personalResult(body: HTMLElement, screen: 'results' | 'podium') {
  const hero = el('div', 'ru-result-hero', body);
  if (screen === 'podium') {
    const title = el('h1', 'ru-class-title', hero);
    title.append(icon('controller'), words.yourPlace);
  }
  const position = el('div', 'ru-result-place', hero);
  const numeral = el('b', 'ru-place-num', position);
  const suffix = el('small', '', position);
  const clocks = el('div', 'ru-result-clocks', hero);
  const elapsed = metric(clocks, screen === 'podium' ? words.raceTime : words.time, 'checker');
  const best = screen === 'results' ? metric(clocks, words.bestLap, 'clock') : undefined;
  best?.node.append(icon('star'));
  let lastPlace = -1, lastStyle = '';
  return (local: UiResult | undefined, skin: UiSkin, place = local?.position, fastest?: number) => {
    visible(hero, !!local);
    if (!local || place === undefined) return;
    if (lastPlace !== place || lastStyle !== skin.style) {
      lastPlace = place;
      lastStyle = skin.style;
      const text = skin.style === 'motorsport' ? 'P' + place : skin.style === 'hover' ? pairs[place] : integers[place];
      label(numeral, text);
      data(numeral, 'face', text);
      data(position, 'place', integers[place]);
      position.setAttribute('aria-label', words.position + ' ' + place);
      label(suffix, skin.style === 'arcade' ? ordinal(place) : '');
    }
    elapsed.update(local.time, local.outLap, local.estimated);
    if (best) {
      visible(best.node, local.outLap === null || local.bestLap !== null);
      best.update(local.bestLap);
      data(best.node, 'gold', String(local.outLap === null && local.bestLap !== null && local.bestLap === fastest));
    }
  };
}

export function resultSummary(body: HTMLElement, cupEnabled: boolean) {
  const personal = personalResult(body, 'results');
  const tables = el('div', 'ru-result-tables', body);
  const order = el('div', 'ru-finish-order', tables);
  const raceTitle = el('h2', 'ru-class-title', order);
  raceTitle.append(icon('checker'), 'Finish order');
  const drawCup = cupEnabled ? cupSummary(tables) : undefined;
  return { order, update(f: UiFrame, skin: UiSkin, fastest: number) {
    const local = localResult(f);
    personal(local, skin, local?.position, fastest);
    data(tables, 'cup', String(cupEnabled && !!f.cup));
    drawCup?.(f);
  } };
}

function cupSummary(tables: HTMLElement) {
  const cup = el('div', 'ru-cup-summary', tables);
  const cupTitle = el('h2', 'ru-class-title', cup);
  cupTitle.append(icon('trophy'), words.cup);
  const scores = el('div', 'ru-cup-scores', cup);
  const places = Array.from({ length: 8 }, () => {
    const row = el('div', 'ru-cup-line', scores);
    const rank = el('b', '', row);
    const disc = el('i', 'ru-disc', row);
    const crown = el('i', 'ru-score-crown', row);
    crown.append(icon('crown'));
    crown.setAttribute('aria-label', words.cupLeader);
    const points = el('b', '', row), gained = el('small', '', row);
    return { row, rank, disc, crown, points, gained, previousGain: -1 };
  });
  return (f: UiFrame) => {
    visible(cup, !!f.cup);
    if (!f.cup) return;
    for (let i = 0; i < places.length; i++) {
      const p = places[i], standing = f.cup.standings[i];
      visible(p.row, !!standing);
      if (!standing) continue;
      label(p.rank, standing.position);
      const isCpu = resultKind(f, standing.seat) === 'cpu';
      data(p.disc, 'plate', String(isCpu));
      data(p.disc, 'person', String(!isCpu));
      label(p.disc, isCpu ? pairs[seatNumber(standing.seat)] : standing.name);
      css(p.row, '--seat', standing.color);
      data(p.row, 'own', String(standing.you));
      visible(p.crown, standing.position === 1);
      label(p.points, standing.points);
      if (p.previousGain !== standing.gained) {
        p.previousGain = standing.gained;
        label(p.gained, '+' + standing.gained);
      }
    }
  };
}
