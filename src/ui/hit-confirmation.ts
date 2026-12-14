import type { UiFrame, UiHud, UiMoment } from '../seams/ui';
import { css, data, el, label, visible } from './dom';
import { glyph } from './icons';
import { bySeat } from './ranking';
import { pairs } from './strings';

interface VictimChip { seat: number; until: number; node: HTMLElement }

/** A mine can still hit after its driver has used the next item. Each hit owns its full lifetime. */
export function hitConfirmation(pane: HTMLElement) {
  const strip = el('div', 'ru-hits', pane);
  strip.setAttribute('role', 'status');
  visible(strip, false);

  function makeBatch() {
    const row = el('div', 'ru-hit-batch ru-plate', strip);
    const icon = el('i', 'ru-hit-item', row);
    const victims = el('div', 'ru-hit-victims', row);
    return { row, icon, victims, item: undefined as UiMoment['item'], started: 0, until: 0, size: 0, chips: [] as VictimChip[] };
  }
  const batches: ReturnType<typeof makeBatch>[] = [];

  function add(event: UiMoment, racers: UiFrame['racers'], now: number) {
    const victim = bySeat(racers, event.seat);
    if (!event.item || !victim) return;
    let batch = batches.find(b => b.size && b.item === event.item && now - b.started <= .5);
    if (!batch) {
      batch = batches.find(b => !b.size);
      if (!batch) { batch = makeBatch(); batches.push(batch); }
      batch.started = now;
      batch.item = event.item;
      glyph(batch.icon, event.item);
      batch.row.setAttribute('aria-label', event.item + ' hit');
    }
    let i = 0;
    while (i < batch.size && batch.chips[i].seat !== event.seat) i++;
    const chip = batch.chips[i] ??= { node: el('b', 'ru-hit-victim', batch.victims), seat: -1, until: 0 };
    batch.size = Math.max(batch.size, i + 1);
    chip.seat = event.seat;
    chip.until = batch.until = now + 1.6;
    css(chip.node, '--seat', victim.color);
    data(chip.node, 'kind', victim.kind);
    data(chip.node, 'plate', String(victim.kind === 'cpu'));
    label(chip.node, victim.kind === 'cpu' ? pairs[victim.number] : victim.name);
  }

  return (frame: UiFrame, hud: UiHud, process: boolean) => {
    const now = hud.time;
    for (const batch of batches) {
      if (now >= batch.until || now < batch.started || hud.out) batch.size = 0;
    }
    if (process && !hud.out && frame.switches.items) for (const event of frame.moments) {
      if (event.type === 'itemHit' && event.other === hud.seat) add(event, frame.racers, now);
    }
    let active = false;
    for (const batch of batches) {
      visible(batch.row, !!batch.size);
      if (!batch.size) continue;
      active = true;
      for (let i = 0; i < batch.chips.length; i++) visible(batch.chips[i].node, i < batch.size && now < batch.chips[i].until);
    }
    visible(strip, active);
  };
}
