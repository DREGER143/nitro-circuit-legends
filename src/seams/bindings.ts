// What each key and controller button does in a race: the one table core's input reads (src/input/controls.ts) and
// the interface's legends and prompts name. Keys are KeyboardEvent.code values; pad buttons are W3C standard-mapping
// indices (0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu, 10 LS, 11 RS, 12-15 D-pad up/down/left/right).

export type KeyLayout = {
  left: string[];
  right: string[];
  throttle: string[];
  brake: string[];
  drift: string[];
  item: string[];
  nitro: string[];
  back: string[];
};

/** Keyboard: one player on all of it, or two sharing it (left half, right half). */
export const KEY_BINDINGS: { all: KeyLayout; left: KeyLayout; right: KeyLayout } = {
  all: {
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    throttle: ['KeyW', 'ArrowUp'],
    brake: ['KeyS', 'ArrowDown'],
    drift: ['Space', 'ShiftLeft', 'ShiftRight'],
    item: ['KeyE', 'KeyK', 'ControlLeft'],
    nitro: ['KeyQ', 'KeyJ'],
    back: ['KeyC', 'KeyL'],
  },
  left: { left: ['KeyA'], right: ['KeyD'], throttle: ['KeyW'], brake: ['KeyS'], drift: ['Space', 'ShiftLeft'], item: ['KeyE'], nitro: ['KeyQ'], back: ['KeyC'] },
  right: { left: ['ArrowLeft'], right: ['ArrowRight'], throttle: ['ArrowUp'], brake: ['ArrowDown'], drift: ['Slash', 'ShiftRight'], item: ['Period'], nitro: ['Comma'], back: ['Semicolon'] },
};

/** In-race camera controls, enabled only for the creator's switchable camera. */
export const CAMERA_KEYS = ['KeyV', 'KeyM'] as const;
export const CAMERA_PAD = 12; // D-pad Up navigates menus and is free during driving.

/** Pause on a keyboard (one player or shared). */
export const PAUSE_KEYS = ['Escape', 'KeyP'];

/** How to show a key in a prompt. */
export const KEY_LABELS: Record<string, string> = {
  KeyA: 'A', KeyD: 'D', KeyW: 'W', KeyS: 'S', KeyE: 'E', KeyK: 'K', KeyQ: 'Q', KeyJ: 'J', KeyC: 'C', KeyL: 'L', KeyP: 'P',
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift',
  ControlLeft: 'Ctrl', Slash: '/', Period: '.', Comma: ',', Semicolon: ';', Escape: 'Esc',
};

export interface PadBinding {
  /** Standard-mapping button indices that do it (any of them). */
  buttons: number[];
  /** Their names, in the same order, for legends ('RT', 'A'...). */
  labels: string[];
  /** Only when this switch is on (nitro), or only when it is off (look back on X). */
  when?: { nitro: boolean };
}

/** Controller, standard mapping. Steering is the left stick (axis 0) or the D-pad left/right. */
export const PAD_BINDINGS = {
  throttle: { buttons: [7, 0], labels: ['RT', 'A'] },
  brake: { buttons: [6, 1], labels: ['LT', 'B'] },
  steer: { buttons: [14, 15], labels: ['LS', 'D-pad'] },
  drift: { buttons: [5], labels: ['RB'] },
  item: { buttons: [4, 3], labels: ['LB', 'Y'] },
  nitro: { buttons: [2], labels: ['X'], when: { nitro: true } },
  backX: { buttons: [2], labels: ['X'], when: { nitro: false } },
  back: { buttons: [10, 11], labels: ['LS', 'RS'] },
  pause: { buttons: [8], labels: ['View'] },
  /** Menus: D-pad or stick to move, A to choose, B to go back. */
  confirm: { buttons: [0], labels: ['A'] },
  cancel: { buttons: [1], labels: ['B'] },
} satisfies Record<string, PadBinding>;

/**
 * The start boost, per input: the throttle pressed while the 1 shows boosts (the later, the bigger: the last 0.4 s of
 * the 1 is the biggest); held from before the 1, no boost and no stall. Keyboard W or ↑, pad RT or A; touch starts by
 * itself with a small boost.
 */
export const START_BOOST = { window: 1, tiers: [1, 0.7, 0.4] } as const;
