import { KEY_BINDINGS, KEY_LABELS, PAD_BINDINGS, PAUSE_KEYS, type KeyLayout } from '../seams/bindings';
import type { InputDevice, KeyboardHalf, TeachControl } from '../seams/race';

export function keyLegend(half: KeyboardHalf, action: keyof KeyLayout | 'pause', nitroOn: boolean) {
  if (action === 'nitro' && !nitroOn) return [];
  const codes = action === 'pause' ? PAUSE_KEYS : KEY_BINDINGS[half][action];
  return codes.map(code => KEY_LABELS[code]);
}

export function padLegend(action: keyof typeof PAD_BINDINGS, nitroOn: boolean) {
  const binding = PAD_BINDINGS[action];
  if ('when' in binding && binding.when.nitro !== nitroOn) return [];
  return binding.labels;
}

// Glide is a lesson for the existing drift binding on every device.
export type DrivingLesson = TeachControl | 'glide';
export type DrivingControl = Exclude<DrivingLesson, 'glide'>;
export function lessonBinding(lesson: DrivingLesson): DrivingControl {
  return lesson === 'glide' ? 'drift' : lesson;
}

export function bindingLabel(control: DrivingControl, device: Exclude<InputDevice, 'touch'>, keys: KeyboardHalf, nitroOn: boolean) {
  if (device === 'gamepad') return padLegend(control, nitroOn)[0] ?? '';
  if (control === 'steer') return KEY_LABELS[KEY_BINDINGS[keys].left[0]] + '/' + KEY_LABELS[KEY_BINDINGS[keys].right[0]];
  return keyLegend(keys, control, nitroOn)[0] ?? '';
}

export const joinLegend = [
  KEY_LABELS[KEY_BINDINGS.left.throttle[0]], KEY_LABELS[KEY_BINDINGS.right.throttle[0]], PAD_BINDINGS.confirm.labels[0],
].join('  /  ');
