import { finishes, garageOptions, type GarageChoice, type GarageField } from '../cars/garage-choice';
import type { GarageStore } from '../cars/garage-store';
import { carSpec } from '../cars/specs';
import type { MenuMove } from '../seams/ui';
import { seatColor, seatNumber } from '../seams/seats';
import { cycleFocus, el } from './dom';
import { icon } from './icons';
import styles from './styles/garage.css';

import type { garageStand } from '../cars/garage-stand';
const names = { variant: 'Vehicle', pattern: 'Pattern', wheels: 'Wheels', rims: 'Rims', glow: 'Glow' };

export function garageScreen(parent: HTMLElement, store: GarageStore, nextVariant: string, back: () => void,
  open: (area: HTMLElement) => Pick<ReturnType<typeof garageStand>, 'turn' | 'show' | 'dispose'>) {
  const kind = store.kind, options = garageOptions(kind, store.lockedVariant);
  let choice: GarageChoice = store.choice ?? {};
  let variant = choice.variant ?? nextVariant;
  const menu = el('section', 'ru-menu ru-garage', parent);
  menu.dataset.screen = 'garage';
  el('style', '', menu).textContent = styles;
  const header = el('header', 'rg-header', menu);
  const title = el('h1', 'ru-heading', header);
  title.append(icon(kind), 'Garage');
  const exit = el('button', 'ru-btn rg-back', header);
  exit.append(icon('back'), 'Back');
  exit.onclick = back;
  const showroom = el('div', 'rg-showroom', menu);
  const area = el('button', 'rg-stand', showroom);
  area.type = 'button';
  area.setAttribute('aria-label', 'Turn vehicle');
  const hint = el('div', 'rg-turn-hint', showroom);
  el('span', 'rg-drag', hint).textContent = 'Drag to turn';
  el('span', 'rg-keys', hint).textContent = '← → Turn   ·   ↑ ↓ Choose';
  const stand = open(area);
  let pointer: number | null = null, lastX = 0;
  area.onpointerdown = e => {
    if (pointer !== null) return;
    pointer = e.pointerId; lastX = e.clientX;
    area.setPointerCapture(pointer);
  };
  area.onpointermove = e => {
    if (e.pointerId !== pointer) return;
    stand.turn((e.clientX - lastX) * 0.015);
    lastX = e.clientX;
  };
  area.onlostpointercapture = () => { pointer = null; };
  area.onclick = e => { if (!e.detail) stand.turn(Math.PI / 8); };

  const panel = el('div', 'rg-panel ru-plate', menu);
  const paint = el('div', 'rg-paint', panel);
  const plate = el('b', 'rg-number', paint);
  plate.style.backgroundColor = seatColor(0);
  plate.textContent = String(seatNumber(0)).padStart(2, '0');
  el('span', '', paint).textContent = 'Seat paint';
  const stops = [area];
  const updates: (() => void)[] = [];
  function row(field: GarageField, container: HTMLElement) {
    const wrap = el('div', 'rg-row', container);
    wrap.dataset.field = field;
    const caption = el('div', 'rg-label', wrap);
    caption.textContent = names[field];
    const controls = el('div', 'rg-controls', wrap);
    const prev = el('button', 'rg-step', controls);
    prev.append(icon('back'));
    const value = el('strong', 'rg-value', controls);
    value.setAttribute('aria-live', 'polite');
    const next = el('button', 'rg-step', controls);
    next.append(icon('next'));
    const values: readonly string[] = options[field];
    const current = () => field === 'variant' ? variant : choice[field] ??
      (field === 'pattern' ? 'twinStripes' : field === 'glow' ? seatColor(0) : '');
    function step(delta: number) {
      const index = values.indexOf(current());
      const id = values[index < 0 ? (delta > 0 ? 0 : values.length - 1) : cycleFocus(index, delta, values.length)];
      if (field === 'variant') variant = id;
      store.save({ ...choice, variant, [field]: id });
      choice = store.choice!;
      refresh();
    }
    for (const [button, delta] of [[prev, -1], [next, 1]] as const) {
      button.type = 'button';
      button.setAttribute('aria-label', (delta < 0 ? 'Previous ' : 'Next ') + names[field].toLowerCase());
      button.onclick = () => step(delta);
    }
    if (values.length === 1) prev.disabled = next.disabled = true;
    else stops.push(next);
    updates.push(() => {
      const id = current(), colour = field === 'rims' || field === 'glow';
      const word = field === 'variant' ? carSpec(kind, id).label : colour ? finishes[id as keyof typeof finishes] :
        id === 'twinStripes' ? 'Twin stripes' : id.charAt(0).toUpperCase() + id.slice(1);
      value.textContent = word || 'Stock';
      value.classList.toggle('rg-swatch', colour && !!id);
      if (colour && id) value.style.setProperty('--sample', id);
      if (field === 'variant') caption.textContent = names.variant + '  ' + (values.indexOf(id) + 1) + ' / ' + values.length;
    });
  }
  row('variant', showroom);
  if (kind === 'scifi') row('glow', panel);
  else for (const field of ['pattern', 'wheels', 'rims'] as const) row(field, panel);
  stops.push(exit);
  function refresh() {
    for (const update of updates) update();
    stand.show(choice, variant);
  }
  refresh();
  area.focus({ preventScroll: true });
  return {
    screen: 'garage' as const,
    update() {},
    refreshLabels() {},
    navigate(move: MenuMove) {
      if (move === 'back') return back();
      const active = document.activeElement as HTMLButtonElement;
      const buttons = active.closest('.rg-controls');
      const next = buttons?.lastElementChild as HTMLButtonElement | undefined;
      if (move === 'confirm') active.click();
      else if (move === 'up' || move === 'down') {
        const i = stops.indexOf(next ?? active);
        stops[cycleFocus(i, move === 'up' ? -1 : 1, stops.length)].focus({ preventScroll: true });
      } else if (buttons && next) {
        const step = move === 'left' ? buttons.firstElementChild as HTMLButtonElement : next;
        step.focus({ preventScroll: true });
        step.click();
      } else stand.turn(move === 'left' ? -0.28 : 0.28);
    },
    dispose() { stand.dispose(); menu.remove(); },
  };
}
