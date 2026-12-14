/** The listing's name, written in by the build (build.mjs); the catalogue itself is never bundled. */
declare const __LISTING_NAME__: string | undefined;
import type { UiAction, UiCup, UiFrame, UiOptions, UiSkin } from '../seams/ui';
import type { ActionSink, MenuMove } from '../seams/race';
import { css, cycleFocus, data, el, gameImage, label, visible } from './dom';
import { glyph, icon, type Glyph } from './icons';
import type { MinimapOutline } from '../seams/track';
import { resultKind, bySeat, byPlace } from './ranking';
import { lastRaceClock, localResult, personalResult, resultSummary } from './result-summary';
import { photoRunner } from './moments';
import { pauseSheet } from './pause';
import { joinLegend } from './controls';
import { localGrid, onlineGrid } from './lobby-grid';
import { seatNumber } from './seat-colors';
import { integers, pairs, resultTimeLabel, timeLabel, words as w } from './strings';

// The same seat disc and identity travel from the finish order to the podium.
function entrant(parent: HTMLElement) {
  const number = el('i', 'ru-car-number', parent), name = el('strong', 'ru-driver', parent);
  return (f: UiFrame, row: { seat: number; name: string }) => {
    const car = bySeat(f.racers, row.seat);
    const kind = resultKind(f, row.seat);
    label(number, pairs[car?.number ?? seatNumber(row.seat)]);
    data(number, 'plate', String(kind === 'cpu'));
    visible(name, kind !== 'cpu');
    if (kind !== 'cpu') label(name, row.name);
  };
}

function podiumCup(body: HTMLElement) {
  const cup = el('div', 'ru-podium-cup', body);
  const title = el('h2', 'ru-class-title', cup);
  title.append(icon('trophy'), w.cup);
  const strip = el('div', 'ru-cup-strip ru-plate', cup);
  const scores = Array.from({ length: 4 }, () => {
    const cell = el('div', 'ru-cup-slot', strip);
    const rank = el('small', '', cell);
    const disc = el('i', 'ru-disc', cell);
    const you = el('span', 'ru-strip-you', cell);
    label(you, w.you);
    const points = el('b', '', cell);
    return { cell, rank, disc, you, points, position: 0, score: -1 };
  });

  return (f: UiFrame, own: UiCup['standings'][number] | undefined) => {
    const standings = f.cup?.standings;
    visible(cup, !!standings?.length);
    if (standings) {
      for (let i = 0; i < scores.length; i++) {
        const slot = scores[i];
        const standing = i < 3 ? byPlace(standings, i + 1) : own && own.position > 3 ? own : undefined;
        visible(slot.cell, !!standing);
        if (!standing) continue;
        css(slot.cell, '--seat', standing.color);
        const isCpu = resultKind(f, standing.seat) === 'cpu';
        data(slot.disc, 'plate', String(isCpu));
        label(slot.disc, pairs[seatNumber(standing.seat)]);
        visible(slot.you, !isCpu);
        if (!isCpu) label(slot.you, standing.name);
        if (slot.position !== standing.position) {
          slot.position = standing.position;
          label(slot.rank, 'P' + standing.position);
        }
        if (slot.score !== standing.points) {
          slot.score = standing.points;
          label(slot.points, standing.points + ' ' + w.points);
        }
      }
    }
  };
}

function podiumScreen(body: HTMLElement, cupEnabled: boolean) {
  const personal = personalResult(body, 'podium');
  const drawCup = cupEnabled ? podiumCup(body) : undefined;
  const line = el('div', 'ru-podium', body);
  const medals = [2, 1, 3].map((place) => {
    const node = el('div', 'ru-medal', line);
    data(node, 'place', String(place));
    const medal = el('b', 'ru-medal-rank', node);
    medal.append(icon('medal'));
    label(el('span', '', medal), place);
    const driver = el('div', 'ru-entrant', node);
    const identity = entrant(driver);
    return { place, node, identity, clock: lastRaceClock(node) };
  });
  return (f: UiFrame, skin: UiSkin) => {
    const local = localResult(f);
    const standings = cupEnabled ? f.cup?.standings : undefined;
    const own = standings && local && bySeat(standings, local.seat);
    personal(local, skin, own?.position);
    drawCup?.(f, own);
    for (let i = 0; i < medals.length; i++) {
      const medal = medals[i];
      const r = standings ? byPlace(standings, medal.place) : byPlace(f.results, medal.place);
      visible(medal.node, !!r);
      if (!r) continue;
      css(medal.node, '--seat', r.color);
      medal.identity(f, r);
      medal.clock(bySeat(f.results, r.seat));
    }
  };
}

export function errorPlate(parent: HTMLElement) {
  const plate = el('div', 'ru-error ru-plate', parent);
  plate.setAttribute('role', 'status');
  plate.append(icon('alert'));
  const message = el('span', '', plate);
  return (text: string) => {
    label(message, text);
    visible(plate, !!text);
  };
}

/**
 * The pushes' offers under the results' buttons (src/pushes.ts): Share result, Race friends, the rewarded turbo start
 * and the priced turbo pack, with one line of status. Rebuilt only when what they say changes.
 */
function offerRow(parent: HTMLElement, source: NonNullable<UiOptions['offers']>, send: ActionSink, changed: () => void) {
  const row = el('div', 'ru-offers', parent);
  const list = el('div', 'ru-offer-list', row);
  const status = el('small', 'ru-offer-note ru-plate', row);
  status.setAttribute('role', 'status');
  let key = '', shownNote = '';
  return () => {
    const offers = source.list(), note = source.note();
    const next = offers.map(o => [o.id, o.label, o.note ?? '', o.price ?? '', o.disabled ? 1 : 0].join('|')).join('/');
    if (next !== key) {
      key = next;
      const focused = (document.activeElement as HTMLElement | null)?.id;
      list.replaceChildren();
      for (const o of offers) {
        const node = el('button', 'ru-offer ru-plate', list);
        node.type = 'button';
        node.id = o.id;
        node.disabled = !!o.disabled;
        label(el('b', '', node), o.label);
        if (o.price) label(el('span', 'ru-offer-price', node), o.price);
        if (o.note) label(el('small', '', node), o.note);
        node.setAttribute('aria-label', [o.label, o.price, o.note].filter(Boolean).join(' · '));
        node.onclick = () => send({ type: 'offer', id: o.id });
        if (focused === o.id && !o.disabled) node.focus({ preventScroll: true });
      }
      visible(list, offers.length > 0);
      changed();
    }
    if (note !== shownNote) { shownNote = note; label(status, note); }
    visible(status, !!note);
    visible(row, offers.length > 0 || !!note);
  };
}

type Screen = Exclude<UiFrame['screen'], 'race'> | 'cup' | 'pause' | 'party';
type Command = Exclude<UiAction['type'], 'control' | 'camera' | 'offer'> | 'cup' | 'soloRace' | 'garage';
export function makeTitle(body: HTMLElement, suppliedTitle: string | null) {
  const titleText = suppliedTitle?.trim() || (typeof __LISTING_NAME__ === 'string' ? __LISTING_NAME__ : '');
  const crest = el('div', 'ru-crest', body);
  const wings = el('div', 'ru-wings', crest);
  wings.append(icon('checker'), icon('checker'), icon('wing'));
  if (!titleText) el('i', 'ru-empty-emblem', crest).append(icon('trophy'));
  const title = el('h1', 'ru-title', crest);
  label(title, titleText ?? '');
  css(
    title,
    '--word-length',
    String(Math.max(1, Math.ceil((titleText?.length ?? 0) / 2.5), ...(titleText ?? '').split(/\s+/).map(word => Array.from(word).length))),
  );
  visible(title, !!titleText);
  const logo = gameImage(body, 'ru-logo', title, loaded => visible(crest, !loaded));
  return (skin: UiSkin) => logo(skin.images?.logo);
}

export function makeScreen(
  parent: HTMLElement,
  screen: Screen,
  options: UiOptions,
  send: ActionSink,
  openCup: () => void,
  priorLeader: number,
  switches: UiFrame['switches'],
  openGarage?: () => void,
) {
  const menu = el('section', 'ru-menu', parent);
  data(menu, 'screen', screen === 'party' ? 'lobby' : screen);
  const stage = el('div', 'ru-stage', menu);
  const body = el('div', 'ru-menu-content', stage);
  const actions = el('div', 'ru-actions', stage);
  const buttons: HTMLButtonElement[] = [], enabled: HTMLButtonElement[] = [];
  let rebuildFocus = true, focusPrimary = true;
  function button(command: Command, name: string, symbol: Glyph, primary = false) {
    const node = el('button', 'ru-btn', actions);
    node.type = 'button';
    const image = el('i', 'ru-btn-icon', node);
    const text = el('span', '', node);
    data(node, 'primary', String(primary));
    let lastTitle = '', shown = true, disabled = false;
    function update(cmd: Command, title: string, g: Glyph) {
      data(node, 'command', cmd);
      label(text, title);
      glyph(image, g);
      if (lastTitle !== title) { node.setAttribute('aria-label', title); lastTitle = title; }
    }
    function available(show: boolean, locked = false) {
      if (shown === show && disabled === locked) return;
      if (document.activeElement === node && (!show || locked)) focusPrimary = true;
      shown = show; disabled = locked; rebuildFocus = true;
      visible(node, show);
      if (node.disabled !== locked) node.disabled = locked;
    }
    update(command, name, symbol);
    node.onclick = () => {
      const c = node.dataset.command as Command;
      if (c === 'cup') openCup();
      else if (c === 'garage') openGarage?.();
      else if (c === 'soloRace') {
        send({ type: 'quit' });
        send({ type: 'play' });
      } else send({ type: c });
    };
    buttons.push(node);
    return { node, update, available };
  }
  /** Puts `first` before the others (DOM and focus order) while `on`, back in its own place when not; focuses it. */
  function lead(first: ReturnType<typeof button>, after: ReturnType<typeof button>, on: boolean) {
    const ahead = buttons.indexOf(first.node) < buttons.indexOf(after.node);
    if (on === ahead) return;
    buttons.splice(buttons.indexOf(first.node), 1);
    if (on) {
      buttons.splice(buttons.indexOf(after.node), 0, first.node);
      after.node.before(first.node);
    } else {
      buttons.splice(buttons.indexOf(after.node) + 1, 0, first.node);
      after.node.after(first.node);
    }
    data(first.node, 'primary', String(on));
    data(after.node, 'primary', String(!on));
    rebuildFocus = true;
    focusPrimary = true;
  }
  function heading(title: string, symbol: Glyph) {
    const heading = el('h1', 'ru-heading', body);
    heading.append(icon(symbol));
    const caption = el('span', '', heading);
    label(caption, title);
    return caption;
  }
  let sheet: ReturnType<typeof pauseSheet> | undefined;
  let update: (f: UiFrame, skin: UiSkin, outline?: MinimapOutline, finishedSeats?: number) => void = () => {};
  if (screen === 'title') {
    const updateTitle = makeTitle(body, options.title);
    const play = button('play', w.play, 'play', true);
    menu.onclick = e => {
      if (e.target instanceof Element && !e.target.closest('button')) play.node.click();
    };
    const party = switches.party ? button('party', w.party, 'party') : undefined;
    const local = switches.localParty ? button('localParty', w.localParty, 'controller') : undefined;
    if (switches.garage && options.garage) button('garage', 'Garage', options.garage.kind);
    update = (f, skin) => {
      updateTitle(skin);
      party?.available(f.lobby.partyAvailable);
      local?.available(f.lobby.localAvailable);
    };
  } else if (screen === 'pause') {
    sheet = pauseSheet(body, switches.minimap);
    const drawSheet = sheet.update;
    button('resume', w.resume, 'play', true);
    const rejoin = switches.party ? button('party', 'Rejoin party', 'party') : undefined;
    button('restart', w.restart, 'restart');
    button('quit', w.quit, 'back');
    update = (f, skin, outline) => {
      drawSheet(f, skin, outline);
      rejoin?.available(f.lobby.state === 'error');
    };
  } else if (screen === 'lobby' || screen === 'party') {
    const caption = heading(w.grid, 'checker');
    const hint = switches.localParty && el('small', 'ru-join-hint ru-plate', body);
    if (hint) hint.append(icon('controller'));
    const joinText = hint && el('b', '', hint);
    const grid = el('div', 'ru-roster', body);
    let gridMode: 'local' | 'online' | undefined;
    let drawGrid: ReturnType<typeof onlineGrid>;
    const showError = switches.party ? errorPlate(body) : undefined;
    const fillHint = switches.rivals && switches.party && el('div', 'ru-party-fill', body);
    if (fillHint) fillHint.append(icon('chip'), 'Computer drivers fill open seats');
    const start = button('play', w.play, 'play', true);
    const invite = switches.party ? button('invite', w.invite, 'invite') : undefined;
    const back = button('quit', w.quit, 'back');
    back.node.classList.add('ru-back');
    let previousReady = -1, previousNeed = -1, readyText = '', startingText = '';
    let previousLocalCount = -1;
    const openedAt = performance.now();
    update = (f, skin) => {
      const l = f.lobby, local = screen === 'lobby' && switches.localParty && l.mode === 'local';
      const mode = local ? 'local' : 'online';
      if (mode !== gridMode) {
        gridMode = mode;
        data(menu, 'grid', mode);
        grid.replaceChildren();
        drawGrid = local ? localGrid(grid) : onlineGrid(grid, switches.rivals);
      }
      const preview = screen === 'party';
      const failed = !!l.error || !l.partyAvailable;
      const joining = !local && l.state === 'joining';
      const disconnected = !local && l.state === 'error';
      // Retry reconnects to the same party; offered first, in every lobby mode, whenever the lobby is in error.
      const retry = switches.party && l.state === 'error';
      const noHost = l.error.includes('in PlayDrop to invite');
      const pending = preview || joining || disconnected;
      data(menu, 'pending', String(pending));
      label(caption, local ? w.localParty : joining ? 'Joining party' : preview && !failed && performance.now() - openedAt < 1500 ? 'Opening party' : pending ? 'Party grid' : w.grid);
      if (fillHint) visible(fillHint, preview || disconnected);
      if (hint) visible(hint, local);
      if (local && joinText && previousLocalCount !== l.members.length) {
        label(joinText, l.members.length === 4 ? '4/4' : joinLegend + '  ·  ' + w.join);
        if (previousLocalCount === 0 && l.members.length) focusPrimary = true;
        previousLocalCount = l.members.length;
      }
      const acknowledged = f.screen === 'race' && f.countdown > 0 && !local && l.state === 'lobby';
      drawGrid(f, skin.style, acknowledged, pending);
      const starting = !disconnected && (acknowledged || (l.ready > 0 && l.ready === l.need));
      start.available(true, starting || joining || (local && !l.members.length));
      if (l.need !== previousNeed || l.ready !== previousReady) {
        previousNeed = l.need; previousReady = l.ready;
        readyText = w.ready + ' ' + l.ready + '/' + l.need;
        startingText = w.starting + ' ' + l.need + '/' + l.need;
      }
      data(start.node, 'starting', String(starting));
      data(start.node, 'joining', String(joining));
      if (disconnected) start.update('soloRace', 'Play now', 'play');
      else if (preview) start.update('play', 'Play now', 'play');
      else if (joining) start.update('play', w.joining, 'party');
      else if (starting) start.update('play', startingText, 'checker');
      else if (l.youReady) start.update('unready', readyText, 'check');
      else start.update('play', w.play, 'play');
      showError?.(!local && (disconnected || !!l.error || (preview && failed))
        ? disconnected ? 'Couldn’t connect. Try again or play now.' : noHost ? 'Open in PlayDrop to invite friends.' : 'Invites unavailable. You can still race.'
        : '');
      invite?.update(retry ? 'party' : 'invite', retry ? w.retry : w.invite, retry ? 'restart' : 'invite');
      if (retry) invite?.available(true, false);
      else invite?.available(preview || (l.mode === 'online' && l.partyAvailable), noHost || !l.partyAvailable || joining);
      if (invite) lead(invite, start, retry);
      if (retry && local) start.update('soloRace', 'Play now', 'play');
      back.update('quit', pending ? 'Back' : w.quit, 'back');
    };
  } else if (screen === 'podium') {
    update = podiumScreen(body, switches.cup);
    button('next', w.playAgain, 'restart', true);
    button('quit', w.menu, 'home');
  } else {
    const isCup = screen === 'cup';
    if (!isCup) menu.classList.add('ru-classification');
    heading(isCup ? w.cup : w.results, isCup ? 'trophy' : 'checker');
    const progress = switches.cup && el('div', 'ru-progress ru-plate', body);
    const race = progress && el('span', '', progress),
      dots = progress && el('span', '', progress);
    const summary = isCup ? undefined : resultSummary(body, switches.cup);
    const list = el('div', 'ru-ranking', summary?.order ?? body);
    const rows = Array.from({ length: 8 }, (_, index) => {
      const row = el('div', 'ru-row', list);
      css(row, '--delay', index * 60 + 'ms');
      const rank = el('b', 'ru-rank', row);
      rank.append(icon('medal'));
      const badge = el('span', '', rank);
      const driver = el('div', 'ru-entrant', row);
      const identity = entrant(driver);
      const you = isCup ? el('i', 'ru-you', row) : null;
      you?.append(icon('controller'));
      const bar = isCup ? el('div', 'ru-bar', row) : null;
      const fill = bar && el('i', '', bar);
      const clock = bar && lastRaceClock(bar);
      const time = el('span', 'ru-result-time', row);
      const points = switches.cup && el('b', 'ru-points', row);
      return { row, badge, identity, you, fill, clock, time, points, estimated: false, score: -1, gained: -1,
        fraction: -1, seconds: undefined as number | null | undefined, outLap: undefined as number | null | undefined };
    });
    const photo = isCup ? null : el('div', 'ru-photo', list);
    const gap = photo && el('b', '', photo);
    if (photo) {
      photo.prepend(icon('checker'));
      photo.setAttribute('aria-label', w.photoFinish);
      visible(photo, false);
    }
    const crown = isCup ? el('i', 'ru-lead-crown', list) : null;
    if (crown) {
      crown.append(icon('crown'));
      crown.setAttribute('aria-label', w.cupLeader);
      visible(crown, false);
    }
    let photoIndex = -1, photoGap = -1, crownSeat = -1;
    const next = button('next', w.next, 'next', true);
    const quit = button('quit', w.menu, 'home');
    const challenge = !isCup && switches.leaderboard && switches.socialPush ? button('challenge', w.challenge, 'trophy') : undefined;
    const record = challenge && el('small', 'ru-record', challenge.node);
    const showError = !isCup ? errorPlate(body) : undefined;
    const rejoin = !isCup && switches.party ? button('party', w.retry, 'restart') : undefined;
    rejoin?.available(false);
    const drawOffers = !isCup && options.offers ? offerRow(stage, options.offers, send, () => { rebuildFocus = true; }) : undefined;
    const lamps: HTMLElement[] = [];
    let raceIndex = -1, raceCount = -1, previousBest: number | null = null;
    update = (f, skin, _outline, finishedSeats) => {
      const c = switches.cup ? f.cup : null;
      let bestLap = Infinity, maxPoints = 1;
      for (let i = 0; i < f.results.length; i++) {
        bestLap = Math.min(bestLap, f.results[i].bestLap ?? Infinity);
      }
      summary?.update(f, skin, bestLap);
      if (progress) visible(progress, !!c);
      if (c && race && dots) {
        if (raceIndex !== c.race || raceCount !== c.races) {
          raceIndex = c.race; raceCount = c.races;
          label(race, w.race + ' ' + c.race + '/' + c.races);
          while (lamps.length < c.races) lamps.push(el('i', '', dots));
          while (lamps.length > c.races) lamps.pop()!.remove();
          for (let i = 0; i < lamps.length; i++) data(lamps[i], 'on', String(i < c.race));
        }
        for (let i = 0; i < c.standings.length; i++) maxPoints = Math.max(maxPoints, c.standings[i].points);
      }
      for (let i = 0; i < rows.length; i++) {
        const entry = rows[i], { row, badge, identity, you, fill, time, points } = entry;
        const r = isCup ? c?.standings[i] : f.results[i];
        visible(row, !!r);
        if (!r) continue;
        css(row, '--seat', r.color);
        data(row, 'own', String(r.you));
        data(row, 'place', integers[r.position]);
        label(badge, r.position);
        identity(f, r);
        if (you) visible(you, r.you);
        if ('gained' in r) {
          entry.clock?.(bySeat(f.results, r.seat));
          const fraction = r.points / maxPoints;
          if (fill && entry.fraction !== fraction) { css(fill, 'transform', 'scaleX(' + fraction + ')'); entry.fraction = fraction; }
          if (r.points !== entry.score) label(time, r.points + ' ' + w.points);
          if (points && r.gained !== entry.gained) { label(points, '+' + r.gained); entry.gained = r.gained; }
        } else {
          if (entry.seconds !== r.time || entry.outLap !== r.outLap || entry.estimated !== r.estimated) {
            label(time, r.outLap === null ? resultTimeLabel(r.time, r.estimated) : w.outLap + ' ' + r.outLap);
            data(row, 'out', String(r.outLap !== null));
            entry.seconds = r.time;
            entry.outLap = r.outLap;
            entry.estimated = r.estimated;
          }
          if (points && entry.score !== r.points) label(points, '+' + r.points);
          if (points) visible(points, !!c);
        }
        entry.score = r.points;
      }
      if (photo && gap) {
        const i = photoRunner(f, finishedSeats);
        if (i !== photoIndex) {
          visible(photo, i >= 0);
          if (i >= 0) {
            rows[i].row.before(photo);
            if (!matchMedia('(prefers-reduced-motion:reduce)').matches)
              photo.animate([{ filter: 'brightness(2.2)' }, { filter: 'brightness(1)' }], { duration: 600 });
          }
          photoIndex = i;
        }
        if (i >= 0) {
          const seconds = f.results[i].time! - f.results[i - 1].time!;
          if (seconds !== photoGap) {
            label(gap, seconds.toFixed(2) + w.seconds);
            photoGap = seconds;
          }
        }
      }
      if (crown && c) {
        const winner = byPlace(c.standings, 1);
        if (winner && crownSeat !== winner.seat) {
          const fromSeat = crownSeat < 0 ? priorLeader : crownSeat;
          crownSeat = winner.seat;
          const to = c.standings.indexOf(winner);
          visible(crown, true);
          css(crown, 'grid-row', (to + 1) + ' / ' + (to + 2));
          const old = bySeat(c.standings, fromSeat);
          if (old && fromSeat !== crownSeat) {
            const target = rows[to].row, from = rows[c.standings.indexOf(old)].row;
            data(target, 'leadChange', 'true');
            if (!matchMedia('(prefers-reduced-motion:reduce)').matches) {
              const dy = from.offsetTop - target.offsetTop;
              crown.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'translateY(0)' }],
                { duration: 900, easing: 'cubic-bezier(.35,0,.15,1)' });
            }
          }
        }
      }
      if (isCup) next.update('next', c?.final ? w.podium : w.nextRace, c?.final ? 'trophy' : 'next');
      else next.update(c ? 'cup' : 'play', c ? w.next : w.raceAgain, c ? 'next' : 'restart');
      quit.available(!isCup);
      showError?.(f.lobby.error);
      if (rejoin) {
        const lost = f.lobby.state === 'error';
        rejoin.available(lost, false);
        lead(rejoin, next, lost);
      }
      const canChallenge = !isCup && f.switches.leaderboard && f.switches.socialPush && f.best !== null && f.canChallenge === true && localResult(f)?.outLap == null;
      challenge?.available(canChallenge, !canChallenge);
      if (challenge && record && f.best !== null && previousBest !== f.best) {
        const time = timeLabel(f.best);
        label(record, time);
        const title = w.challenge + ' ' + time;
        challenge.node.setAttribute('aria-label', title);
      }
      previousBest = f.best;
      drawOffers?.();
    };
  }
  function focus(button?: HTMLButtonElement) {
    button?.focus({ preventScroll: true });
  }
  function navigate(move: MenuMove) {
    if (move === 'back') {
      if (screen === 'pause') send({ type: 'resume' });
      if (screen === 'lobby' || screen === 'party' || screen === 'podium') send({ type: 'quit' });
      return;
    }
    const items = enabled,
      current = items.indexOf(document.activeElement as HTMLButtonElement);
    if (move === 'confirm') items[Math.max(0, current)]?.click();
    else focus(items[cycleFocus(current, move === 'up' || move === 'left' ? -1 : 1, items.length)]);
  }
  return {
    screen,
    navigate,
    refreshLabels() { sheet?.refreshLabels(); },
    update(f: UiFrame, skin: UiSkin, outline?: MinimapOutline, finishedSeats?: number) {
      update(f, skin, outline, finishedSeats);
      if (rebuildFocus) {
        enabled.length = 0;
        for (let i = 0; i < buttons.length; i++) if (!buttons[i].disabled && !buttons[i].hidden) enabled.push(buttons[i]);
        for (const offer of stage.querySelectorAll<HTMLButtonElement>('.ru-offer')) if (!offer.disabled) enabled.push(offer);
        rebuildFocus = false;
      }
      if (focusPrimary) { focus(enabled[0]); focusPrimary = false; }
    },
    dispose() {
      sheet?.dispose();
      menu.remove();
    },
  };
}
