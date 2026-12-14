import { START_BOOST } from '../seams/bindings';
import type { UiHud } from '../seams/ui';
import type { InputDevice, KeyboardHalf } from '../seams/race';
import { bindingLabel, lessonBinding, type DrivingControl, type DrivingLesson } from './controls';
import { data, el, label, visible } from './dom';
import { glyph, type Glyph } from './icons';
import { words } from './strings';

const touchGlyph: Record<DrivingControl, Glyph> = {
  throttle: 'hand', steer: 'steer', brake: 'brake', drift: 'drift', item: 'itemBox', nitro: 'flame',
};

/** The same input cap travels from the start gantry to the driving lessons. */
function bindingCap(parent: HTMLElement) {
  const key = el('span', 'ru-binding', parent);
  key.setAttribute('role', 'img');
  const face = el('i', '', key);
  const text = el('b', '', key);
  return (control: DrivingControl, { device, keys, nitro }: UiHud) => {
    const pad = control === 'steer' ? 'stick' : control === 'nitro' ? 'pad' : 'shoulder';
    glyph(face, device === 'touch' ? touchGlyph[control] : device === 'gamepad' ? pad : 'key');
    const legend = device === 'touch' ? '' : bindingLabel(control, device, keys, nitro !== null);
    label(text, legend);
    key.setAttribute('aria-label', legend || words[control]);
  };
}

export function launchPrompt(count: HTMLElement) {
  const plate = el('div', 'ru-launch ru-plate', count);
  const lead = el('span', '', plate);
  label(lead, 'Press');
  const cap = bindingCap(plate);
  const when = el('b', '', plate);
  const instruction = 'on ' + Math.ceil(START_BOOST.window);
  let lastDevice: InputDevice | undefined, lastKeys: KeyboardHalf | undefined;
  return (h: UiHud, step: number) => {
    visible(plate, step > 0 && h.teach === 'throttle' && h.device !== 'touch');
    if (step <= 0 || h.device === 'touch') return;
    if (h.device !== lastDevice || h.keys !== lastKeys) {
      cap('throttle', h);
      lastDevice = h.device;
      lastKeys = h.keys;
    }
    const remaining = -h.time;
    const ready = remaining > 0 && remaining <= START_BOOST.window;
    label(when, ready ? 'Now' : instruction);
    data(plate, 'ready', String(ready));
  };
}

export function teaching(parent: HTMLElement, drift: boolean) {
  const prompt = el('div', 'ru-teach ru-plate', parent);
  const hold = drift && el('span', 'ru-teach-action', prompt);
  const cap = bindingCap(prompt);
  const text = el('span', '', prompt);
  let lastLesson: DrivingLesson | null | undefined, lastDevice: InputDevice | undefined;
  let lastKeys: KeyboardHalf | undefined;
  return (lesson: DrivingLesson | null, h: UiHud) => {
    const { device, keys } = h;
    if (lesson === 'nitro' && h.nitro === null) lesson = null;
    if (lastLesson === lesson && lastDevice === device && keys === lastKeys) return;
    lastKeys = keys;
    lastLesson = lesson;
    lastDevice = device;
    visible(prompt, !!lesson);
    if (!lesson) return;
    const control = lessonBinding(lesson);
    const isDrift = lesson === 'drift';
    const glide = lesson === 'glide';
    data(prompt, 'lesson', lesson);
    cap(control, h);
    if (hold) {
      visible(hold, isDrift || glide);
      label(hold, 'Hold');
    }
    label(text, isDrift ? 'to drift' : glide ? 'to glide' : device === 'touch' && control === 'throttle' ? words.automatic : words[control]);
  };
}
