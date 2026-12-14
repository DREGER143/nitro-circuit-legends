import { TOUCH_CONTROLS, TOUCH_STEER_PX, type ActionSink, type TouchControl } from '../seams/race';
import type { Switches } from '../seams/ids';
import type { UiHud } from '../seams/ui';
import { css, data, el, visible } from './dom';
import { glyph, icon } from './icons';
import { words } from './strings';

export function steerValue(dx: number) {
  return Math.max(-1, Math.min(1, dx / TOUCH_STEER_PX));
}

// The painted knob travels in subpixel increments. The input sink still receives the full analog value.
const thumbPositions = Array.from({ length: 201 }, (_, i) => 'translateX(' + (i - 100) * .36 + '%)');
export function touchControls(parent: HTMLElement, send: ActionSink, switches?: Switches, switchCamera = false) {
  // Every control is a direct child of the group (core's switch tests read them there); CSS places the thumb cluster.
  const group = el('div', 'ru-touch', parent);
  const held = new Map<TouchControl, { pointer: number; x: number; view: number }>();
  function release(control: TouchControl) {
    const press = held.get(control);
    if (!press) return;
    held.delete(control);
    send({ type: 'control', control, view: press.view, value: 0 });
  }
  let view = 0;
  if (switchCamera) {
    const button = el('button', 'ru-control ru-camera', group);
    button.type = 'button';
    button.tabIndex = -1;
    button.setAttribute('aria-label', 'Switch camera');
    el('span', 'ru-ring', button).append(icon('camera'));
    button.onclick = () => send({ type: 'camera', view });
  }
  const enabled = switches ? TOUCH_CONTROLS.filter(control =>
    control === 'steer' || control === 'brake' || switches[control === 'item' ? 'items' : control]) : TOUCH_CONTROLS;
  const controls = enabled.map((control) => {
    const button = el('button', 'ru-control ru-' + control, group);
    button.type = 'button';
    button.tabIndex = -1;
    button.setAttribute('aria-label', words[control]);
    const ring = el('span', 'ru-ring', button);
    const knob = el('span', 'ru-knob', ring);
    const teaching = el('i', 'ru-finger', ring);
    teaching.append(icon('hand'));
    glyph(knob, control === 'nitro' ? 'flame' : control === 'item' ? 'itemBox' : control);
    const reset = () => {
      release(control);
      data(button, 'pressed', 'false');
      css(ring, 'left', '');
      css(ring, 'top', '');
      css(knob, 'transform', '');
    };
    button.onpointerdown = (e) => {
      if (held.has(control) || e.button !== 0) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      held.set(control, { pointer: e.pointerId, x: e.clientX, view });
      data(button, 'pressed', 'true');
      if (control === 'steer') {
        const rect = button.getBoundingClientRect();
        // Allow the knob to travel past the ring at full steering lock.
        const radius = Math.ceil(ring.offsetWidth * 0.65) + 3;
        const cornerW = parseFloat(parent.style.getPropertyValue('--left-w'));
        const cornerH = parseFloat(parent.style.getPropertyValue('--left-h'));
        const x = Math.max(radius, Math.min(rect.width - radius, e.clientX - rect.left));
        const pause = parent.querySelector('.ru-pause')?.getBoundingClientRect();
        const pauseBottom = pause && x - radius < pause.right - rect.left ? pause.bottom - rect.top : 0;
        const minY = radius + Math.max(pauseBottom, x - radius < cornerW ? cornerH : 0);
        const y = Math.max(minY, Math.min(rect.height - radius, e.clientY - rect.top));
        css(ring, 'left', x + 'px');
        css(ring, 'top', y + 'px');
      }
      send({ type: 'control', control, view, value: control === 'steer' ? 0 : 1 });
    };
    button.onpointermove = (e) => {
      const press = held.get(control);
      if (control !== 'steer' || press?.pointer !== e.pointerId || !press) return;
      const value = steerValue(e.clientX - press.x);
      css(knob, 'transform', thumbPositions[Math.round(value * 100) + 100]);
      send({ type: 'control', control, view: press.view, value });
    };
    button.onpointerup =
      button.onpointercancel =
      button.onlostpointercapture =
        (e) => {
          if (held.get(control)?.pointer === e.pointerId) reset();
        };
    return { control, button, knob, reset };
  });
  return {
    update(h: UiHud, switches: Switches, teaching: UiHud['teach']) {
      view = h.view;
      for (let i = 0; i < controls.length; i++) {
        const { control, button, knob, reset } = controls[i];
        const show =
          h.device === 'touch' &&
          (control === 'steer' || control === 'brake' || switches[control === 'item' ? 'items' : control]);
        visible(button, show);
        if ((!show || held.get(control)?.view !== view) && held.has(control)) reset();
        data(button, 'teach', String(teaching === control));
        if (control === 'item') glyph(knob, h.item || 'itemBox');
      }
    },
    dispose() {
      controls.forEach((c) => c.reset());
      group.remove();
    },
  };
}
