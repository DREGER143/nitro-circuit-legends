import type { UiFrame, UiStyle } from '../seams/ui';
import { css, data, el, label, visible } from './dom';
import { glyph, icon, type Glyph } from './icons';
import { bySeat } from './ranking';
import { seatNumber } from './seat-colors';
import { pairs, words } from './strings';

export function localGrid(root: HTMLElement) {
  const slots = Array.from({ length: 4 }, () => {
    const node = el('div', 'ru-seat', root);
    const face = el('b', 'ru-seat-face', node);
    const check = el('i', 'ru-ready', node);
    check.append(icon('check'));
    const name = el('span', 'ru-seat-name', node);
    return { node, face, check, name };
  });
  return (frame: UiFrame) => {
    for (let seat = 0; seat < slots.length; seat++) {
      const { node, face, check, name } = slots[seat];
      const member = bySeat(frame.lobby.members, seat);
      data(node, 'empty', String(!member));
      data(node, 'own', String(!!member?.you));
      data(node, 'away', String(!!member?.away));
      css(node, '--seat', bySeat(frame.racers, seat)?.color ?? member?.color ?? 'var(--hud-plate)');
      label(face, member ? pairs[seat + 1] : '+');
      label(name, member?.name ?? '');
      visible(name, !!member);
      visible(check, !!member?.ready);
    }
  };
}

const helmets: Record<UiStyle, Glyph> = { arcade: 'kartHelmet', motorsport: 'raceHelmet', hover: 'flightHelmet' };

export function onlineGrid(root: HTMLElement, rivals: boolean) {
  const drivers = el('div', 'ru-grid-drivers', root);
  const reserves = rivals && el('div', 'ru-grid-reserves', root);
  if (reserves) {
    el('span', 'ru-grid-cpu', reserves).append(icon('chip'));
    reserves.setAttribute('aria-label', 'Computer drivers');
  }

  function driverToken() {
    const token = el('div', 'ru-grid-driver', drivers);
    const portrait = el('div', 'ru-driver-portrait', token);
    const helmet = el('i', 'ru-driver-helmet', portrait);
    const lamp = el('i', 'ru-driver-check', portrait);
    lamp.setAttribute('role', 'img');
    lamp.setAttribute('aria-label', words.ready);
    lamp.append(icon('check'));
    const own = el('small', 'ru-driver-you', portrait);
    label(own, words.you);
    const plate = el('div', 'ru-driver-plate', token);
    const number = el('b', 'ru-grid-number', plate);
    const name = el('span', 'ru-grid-name', plate);
    return { token, helmet, number, name, lamp, own };
  }
  const open = el('div', 'ru-open-grid', drivers);
  open.append(icon('invite'));
  const openCount = el('b', '', open);
  visible(open, false);
  const people: ReturnType<typeof driverToken>[] = [];
  const cpus: HTMLElement[] = [];
  return (frame: UiFrame, style: UiStyle, acknowledged: boolean, preview = false) => {
    const members = frame.lobby.members;
    const ownSeat = frame.huds[0]?.seat ?? 0;
    const local = preview && !members.length ? bySeat(frame.racers, ownSeat) : undefined;
    const countPeople = local ? 1 : members.length;
    data(drivers, 'compact', String(countPeople > 2));
    visible(drivers, countPeople > 0);
    visible(open, preview && frame.racers.length > countPeople);
    if (preview) label(openCount, (frame.racers.length - countPeople) + ' open seats');
    for (let i = 0; i < countPeople; i++) {
      const member = members[i], car = local ?? bySeat(frame.racers, member.seat);
      const { token, helmet, number, name, lamp, own } = people[i] ??= driverToken();
      visible(token, true);
      data(token, 'away', String(!!member?.away));
      css(token, '--seat', car?.color ?? member.color);
      glyph(helmet, helmets[style]);
      label(number, pairs[car?.number ?? seatNumber(member.seat)]);
      label(name, member?.name ?? local?.name ?? words.you);
      visible(own, !!member?.you && member.name !== words.you);
      visible(lamp, !!member?.ready || acknowledged);
    }
    for (let i = countPeople; i < people.length; i++) visible(people[i].token, false);

    if (!reserves) return;
    let count = 0;
    for (const car of frame.racers) {
      if (car === local || bySeat(members, car.seat)) continue;
      const number = cpus[count] ??= el('b', 'ru-grid-reserve', reserves);
      count++;
      visible(number, true);
      data(number, 'plate', 'true');
      css(number, '--seat', car.color);
      label(number, pairs[car.number]);
    }
    for (let i = count; i < cpus.length; i++) visible(cpus[i], false);
    visible(reserves, count > 0);
  };
}
