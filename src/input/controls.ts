// Keyboard, controller and touch, turned into one `Controls` per local player, the device each player last used,
// and menu moves from a controller. Controllers come only through `playdrop.device` (the host's roster); a page
// without the SDK (local development) reads the browser's pads for player 1.
import type { InputDevice, KeyboardHalf, MenuMove, TouchControl } from '../seams/race';
import { CAMERA_KEYS, CAMERA_PAD, KEY_BINDINGS, PAD_BINDINGS, PAUSE_KEYS, type KeyLayout } from '../seams/bindings';
import type { Steering } from '../seams/ids';
import { type Controls, neutral } from '../sim/car';

/** A pad as both the SDK and the browser give it (standard mapping). */
interface Actuator {
  playEffect(type: string, params: { startDelay: number; duration: number; strongMagnitude: number; weakMagnitude: number }): Promise<unknown>;
}

interface PadLike {
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

export interface PadSource {
  gamepad(playerIndex: number): PadLike | null;
}

const DEAD = 0.14;
/** Stick and touch steering curve: fine control near the centre, full lock at the edge. */
export function steerCurve(x: number, dead = DEAD, power = 1.45): number {
  const a = Math.abs(x);
  if (a <= dead) return 0;
  return Math.sign(x) * Math.min(1, Math.pow((a - dead) / (1 - dead), power));
}

/**
 * The `steering` setting's analog curves (power of the stick's and the touch drag's response). A lower power gives
 * more of the wheel for a partial push: `classic` (up to 0.16.0) gave a half-dragged thumb under a third of the lock.
 */
export const STEER_CURVES: Record<Steering, { stick: number; touch: number }> = {
  classic: { stick: 1.45, touch: 1.25 },
  quick: { stick: 1.25, touch: 1 },
  sharp: { stick: 1.1, touch: 0.85 },
};

/** Where a split-screen player's controls come from: a controller (host roster index or browser pad) and/or a half
 * of the shared keyboard (0: WASD, 1: arrows). Alone, player 1 reads the whole keyboard and the first pad. */
export interface InputSource {
  pad: number | null;
  keys: 0 | 1 | null;
}

interface Player {
  device: InputDevice;
  back: boolean;
  source: InputSource | null;
  out: Controls;
  touch: Record<TouchControl, number>;
  touchSteer: number;
  itemWas: boolean;
  /** The View button last poll (pause edge). */
  padItemWas: boolean;
  menuWas: number;
  menuRepeat: number;
}

/** Keyboard layouts: one player alone, or two sharing the keyboard in a local party. */
// The bindings are the shared table in src/seams/bindings.ts (the interface names the same keys and buttons).
const SOLO_KEYS = KEY_BINDINGS.all;
const SHARED_KEYS = [KEY_BINDINGS.left, KEY_BINDINGS.right];
type Layout = KeyLayout;

export class InputHub {
  private keys = new Set<string>();
  private players: Player[] = [];
  private pads: (PadSource | null)[] = [];
  private pauseEdge = false;
  private moves: { move: MenuMove; view: number }[] = [];
  private off: (() => void)[] = [];
  /** Shared keyboard in a local party (two players on one keyboard). */
  sharedKeyboard = false;
  /** The nitro switch: X spends nitro when on, and looks back when off (the stick clicks always look back). */
  nitroOn = false;
  /** The `steering` setting: how much of the wheel a partial stick push or thumb drag gives. */
  steering: Steering = 'quick';

  constructor(
    private pad: PadSource | null,
    private browserPads: boolean,
    views = 1,
  ) {
    this.setViews(views);
    // Held keys are read before the interface's menus take their keys (created first, capture phase), so Up can seat
    // the second player on the join screen and a key pressed on a menu still counts once the race starts. Pause and
    // the page-scroll guard only see what the interface left alone.
    const held = (e: KeyboardEvent) => {
      if (e.repeat && this.keys.has(e.code)) return;
      this.keys.add(e.code);
      const p = this.layoutPlayer(e.code);
      if (p >= 0) this.players[p].device = 'keyboard';
    };
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (PAUSE_KEYS.includes(e.code)) this.pauseEdge = true;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && !(e.target instanceof HTMLInputElement)) e.preventDefault();
    };
    addEventListener('keydown', held, true);
    this.off.push(() => removeEventListener('keydown', held, true));
    const up = (e: KeyboardEvent) => this.keys.delete(e.code);
    const blur = () => this.clear();
    // The first touch switches player 1 to touch, so the ui shows its controls.
    const touch = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && this.players[0] && !this.sharedKeyboard) this.players[0].device = 'touch';
    };
    addEventListener('pointerdown', touch, { capture: true, passive: true });
    this.off.push(() => removeEventListener('pointerdown', touch, { capture: true }));
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', blur);
    this.off.push(() => removeEventListener('keydown', down), () => removeEventListener('keyup', up), () => removeEventListener('blur', blur));
  }

  private cameraPress?: (view?: number) => void;
  private cameraPadHeld?: boolean[];

  enableCameraSwitch(press: (view?: number) => void) {
    this.cameraPress = press;
    this.cameraPadHeld = [];
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey ||
          (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]:not([contenteditable=false])'))) return;
      const half = CAMERA_KEYS.findIndex(code => code === e.code);
      if (half < 0 || (!this.sharedKeyboard && half !== 0)) return;
      const view = this.sharedKeyboard ? this.players.findIndex(p => p.source?.keys === half) : 0;
      press(view < 0 ? undefined : view);
    };
    addEventListener('keydown', key);
    this.off.push(() => removeEventListener('keydown', key));
  }

  /** Split screen: one player per source (two to four); null goes back to one player on everything. */
  assign(sources: InputSource[] | null) {
    this.setViews(sources ? sources.length : 1);
    this.players.forEach((p, i) => {
      p.source = sources ? sources[i] : null;
      if (sources) p.device = sources[i].pad !== null ? 'gamepad' : 'keyboard';
    });
    this.sharedKeyboard = !!sources;
  }

  private joinWas = new Set<string>();
  /**
   * Join requests on the split-screen join screen: a controller's A (or Start) not yet seated, or a keyboard half's
   * own key (W for the left half, Up for the right half). Each request is returned once.
   */
  scanJoins(taken: InputSource[]): InputSource[] {
    const found: InputSource[] = [];
    const now = new Set<string>();
    for (let i = 0; i < 4; i++) {
      const pad = this.padAt(i);
      if (pad && (pad.buttons[0]?.pressed || pad.buttons[9]?.pressed)) now.add('pad' + i);
    }
    // Keys that never press an on-screen button (Space and Enter do): W for the left half, Up for the right half.
    if (this.keys.has('KeyW')) now.add('keys0');
    if (this.keys.has('ArrowUp')) now.add('keys1');
    for (const id of now) {
      if (this.joinWas.has(id)) continue;
      const src: InputSource = id.startsWith('pad') ? { pad: Number(id.slice(3)), keys: null } : { pad: null, keys: Number(id.slice(4)) as 0 | 1 };
      if (taken.some(t => (src.pad !== null && t.pad === src.pad) || (src.keys !== null && t.keys === src.keys))) continue;
      found.push(src);
    }
    this.joinWas = now;
    return found;
  }

  private padAt(index: number): PadLike | null {
    const sdkPad = this.pad?.gamepad(index) ?? null;
    if (sdkPad) return sdkPad;
    if (!this.browserPads || typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    // The browser's own slot: a pad unplugged before it does not move this one to another player.
    const pad = navigator.getGamepads()[index];
    return pad && pad.connected && pad.mapping === 'standard' ? pad : null;
  }

  setViews(n: number) {
    while (this.players.length < n)
      this.players.push({
        device: typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard',
        back: false,
        source: null,
        out: neutral(),
        touch: { steer: 0, brake: 0, drift: 0, item: 0, nitro: 0 },
        touchSteer: 0,
        itemWas: false,
        padItemWas: false,
        menuWas: 0,
        menuRepeat: 0,
      });
    this.players.length = n;
  }

  get views() {
    return this.players.length;
  }

  /** A touch control from the ui. */
  control(view: number, control: TouchControl, value: number) {
    const p = this.players[view];
    if (!p) return;
    p.touch[control] = control === 'steer' ? Math.max(-1, Math.min(1, value)) : value > 0 ? 1 : 0;
    p.device = 'touch';
  }

  device(view: number): InputDevice {
    return this.players[view]?.device ?? 'keyboard';
  }

  /** The keyboard keys a view's player drives with: all alone, or one half of a shared keyboard. */
  keyHalf(view: number): KeyboardHalf {
    const p = this.players[view];
    const half = p?.source ? p.source.keys : this.sharedKeyboard ? view : null;
    return half === 0 ? 'left' : half === 1 ? 'right' : 'all';
  }

  /** Escape, P or the controller's View button since the last call. */
  takePause() {
    const p = this.pauseEdge;
    this.pauseEdge = false;
    return p;
  }

  /** Controller menu moves since the last call (only gathered while `menu` was true in `poll`). */
  takeMoves() {
    const m = this.moves;
    this.moves = [];
    return m;
  }

  /** Releases everything: blur, pause, a host overlay, a roster change. */
  clear() {
    this.keys.clear();
    for (const p of this.players) {
      p.out = neutral();
      p.touch = { steer: 0, brake: 0, drift: 0, item: 0, nitro: 0 };
    }
  }

  private layoutPlayer(code: string): number {
    if (!this.sharedKeyboard) return 0;
    for (let i = 0; i < SHARED_KEYS.length; i++)
      if (Object.values(SHARED_KEYS[i]).some(list => list.includes(code))) return this.players.findIndex(p => p.source?.keys === i);
    return -1;
  }

  /** A rumble on the view's controller, where the browser offers one (the standard dual-rumble effect); strong is
   * the heavy motor, weak the light one, both 0..1. Nothing on a keyboard, touch, or a pad without an actuator. */
  rumble(view: number, strong: number, weak: number, ms: number) {
    if (this.players[view]?.device !== 'gamepad') return;
    const act = (this.padFor(view) as (PadLike & { vibrationActuator?: Actuator | null }) | null)?.vibrationActuator;
    if (!act || typeof act.playEffect !== 'function') return;
    act.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })
      .catch(() => {});
  }

  private padFor(view: number): PadLike | null {
    const src = this.players[view]?.source;
    if (src) return src.pad === null ? null : this.padAt(src.pad);
    const sdkPad = this.pad?.gamepad(view) ?? null;
    if (sdkPad) return sdkPad;
    if (!this.browserPads || view !== 0 || typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    for (const g of navigator.getGamepads()) if (g && g.connected && g.mapping === 'standard') return g;
    return null;
  }

  /** Reads every source once per rendered frame. `menu`: a menu shows, so pads navigate instead of driving. */
  poll(dt: number, menu: boolean) {
    this.players.forEach((p, view) => {
      const half = p.source ? p.source.keys : this.sharedKeyboard ? view : null;
      const layout: Layout | null = half !== null ? (SHARED_KEYS[half] as Layout) ?? null : !p.source && view === 0 ? SOLO_KEYS : null;
      const held = (list: string[] | undefined) => !!list && list.some(k => this.keys.has(k));
      const o = p.out;
      let steer = 0, throttle = 0, brake = 0, drift = false, item = false, nitro = false, analog = false, back = false;
      if (layout) {
        steer = (held(layout.right) ? 1 : 0) - (held(layout.left) ? 1 : 0);
        throttle = held(layout.throttle) ? 1 : 0;
        brake = held(layout.brake) ? 1 : 0;
        drift = held(layout.drift);
        item = held(layout.item);
        nitro = held(layout.nitro);
        back = held(layout.back);
      }
      const pad = this.padFor(view);
      if (this.cameraPadHeld) {
        const pressed = !!pad?.buttons[CAMERA_PAD]?.pressed;
        if (pressed && !menu && !this.cameraPadHeld[view]) this.cameraPress?.(view);
        this.cameraPadHeld[view] = pressed;
      }
      if (pad) {
        const b = (i: number) => pad.buttons[i]?.value ?? 0;
        const pressed = (i: number) => !!pad.buttons[i]?.pressed;
        const sx = steerCurve(pad.axes[0] ?? 0, DEAD, STEER_CURVES[this.steering].stick);
        const any = (list: number[]) => list.some(pressed);
        const most = (list: number[]) => {
          let v = 0;
          for (const i of list) v = Math.max(v, pressed(i) ? 1 : b(i));
          return v;
        };
        const dpad = (pressed(PAD_BINDINGS.steer.buttons[1]) ? 1 : 0) - (pressed(PAD_BINDINGS.steer.buttons[0]) ? 1 : 0);
        const gas = most(PAD_BINDINGS.throttle.buttons);
        const stop = most(PAD_BINDINGS.brake.buttons);
        const padDrift = PAD_BINDINGS.drift.buttons.some(i => pressed(i) || b(i) > 0.5);
        const padItem = any(PAD_BINDINGS.item.buttons);
        const padNitro = this.nitroOn && any(PAD_BINDINGS.nitro.buttons);
        back ||= any(PAD_BINDINGS.back.buttons) || (!this.nitroOn && any(PAD_BINDINGS.backX.buttons));
        const active = Math.abs(pad.axes[0] ?? 0) > 0.3 || dpad !== 0 || gas > 0.2 || stop > 0.2 || padDrift || padItem || padNitro;
        if (active) p.device = 'gamepad';
        if (menu) {
          const dir = Math.abs(pad.axes[1] ?? 0) > 0.6 ? ((pad.axes[1] ?? 0) > 0 ? 2 : 1) : Math.abs(pad.axes[0] ?? 0) > 0.6 ? ((pad.axes[0] ?? 0) > 0 ? 4 : 3) : 0;
          const code = pressed(12) ? 1 : pressed(13) ? 2 : pressed(14) ? 3 : pressed(15) ? 4 : pressed(0) ? 5 : pressed(1) ? 6 : dir;
          if (code !== p.menuWas) {
            p.menuRepeat = 0.45;
            if (code) this.moves.push({ move: (['up', 'down', 'left', 'right', 'confirm', 'back'] as MenuMove[])[code - 1], view });
          } else if (code && code <= 4) {
            p.menuRepeat -= dt;
            if (p.menuRepeat <= 0) {
              p.menuRepeat = 0.16;
              this.moves.push({ move: (['up', 'down', 'left', 'right'] as MenuMove[])[code - 1], view });
            }
          }
          p.menuWas = code;
        } else p.menuWas = pressed(0) ? 5 : pressed(1) ? 6 : 0;
        if (any(PAD_BINDINGS.pause.buttons) && !p.padItemWas) this.pauseEdge = true;
        p.padItemWas = any(PAD_BINDINGS.pause.buttons);
        if (Math.abs(sx) > Math.abs(steer) || dpad) {
          steer = dpad || sx;
          analog = !dpad;
        }
        throttle = Math.max(throttle, gas);
        brake = Math.max(brake, stop);
        drift ||= padDrift;
        item ||= padItem;
        nitro ||= padNitro;
      }
      if (p.device === 'touch') {
        const t = p.touch;
        // Throttle is automatic on touch, unless braking.
        if (!layout || (!throttle && !brake)) {
          throttle = t.brake ? 0 : 1;
          brake = t.brake;
          steer = steerCurve(t.steer, 0.06, STEER_CURVES[this.steering].touch);
          analog = true;
          drift ||= t.drift > 0;
          item ||= t.item > 0;
          nitro ||= t.nitro > 0;
        }
      }
      o.steer = steer;
      o.throttle = throttle;
      o.brake = brake;
      o.analog = analog;
      o.drift = drift;
      o.item = item && !p.itemWas;
      o.nitro = nitro;
      o.assist = p.device === 'touch';
      p.back = back && !menu;
      p.itemWas = item;
    });
  }

  /** Look-back held in a view. */
  lookBack(view: number): boolean {
    return this.players[view]?.back ?? false;
  }

  /** Controls of a local view (valid until the next poll). */
  controls(view: number): Controls {
    return this.players[view]?.out ?? neutral();
  }

  dispose() {
    this.off.forEach(f => f());
    this.off = [];
  }
}
