/**
 * Controllers (physical and PlayDrop phones) reach the game only through `playdrop.device`
 * (supported SDK 0.34.1): browser standard axes/buttons per local player. Menu (9) and Home (16)
 * belong to PlayDrop and always read released. A missing or refused controller bridge keeps keyboard and touch.
 */
import type { PlaydropSDK, PlaydropGamepad, ControllerButtonEvent as SDKButtonEvent } from "playdrop-sdk-types";
export type ControllerPad = PlaydropGamepad;
export type ControllerButtonEvent = SDKButtonEvent;
export type ControllerInputDevice = Pick<PlaydropSDK["device"], "enableControllerInput" | "gamepad" | "onButton"> & { onAssignmentChange?: (callback: () => void) => () => void };

export function getControllerInputDevice(
  device: unknown,
): ControllerInputDevice | null {
  const candidate = device as Partial<ControllerInputDevice> | null | undefined;
  if (
    !candidate ||
    typeof candidate.enableControllerInput !== "function" ||
    typeof candidate.gamepad !== "function" ||
    typeof candidate.onButton !== "function"
  ) {
    return null;
  }
  const api = device as PlaydropSDK["device"];
  // Host roster decides who owns P1. These solo examples never steal a P2 pad.
  let roster = api.localPlayers;
  let allowed = api.controllerAvailability !== "blocked";
  const subscriptions: (() => void)[] = [];
  const assignments = new Set<() => void>();
  if (typeof api.onLocalPlayersChange === "function")
    subscriptions.push(api.onLocalPlayersChange(players => { roster = players; assignments.forEach(callback => callback()); }));
  if (typeof api.onControllerChange === "function")
    subscriptions.push(api.onControllerChange(state => { allowed = state.availability !== "blocked"; assignments.forEach(callback => callback()); }));
  globalThis.addEventListener?.("pagehide", () => subscriptions.forEach(off => off()), { once: true });
  return {
    onAssignmentChange: callback => { assignments.add(callback); return () => assignments.delete(callback); },
    enableControllerInput: () => api.enableControllerInput(),
    gamepad: playerIndex => {
      // An empty roster preserves the SDK's supported default physical P1 assignment.
      if (!allowed || (roster?.length && !roster.some(slot => slot.playerIndex === playerIndex))) return null;
      return api.gamepad(playerIndex);
    },
    onButton: callback => {
      const off = api.onButton(event => {
        if (allowed && event.playerIndex === 0 && event.button !== "menu" && event.button !== "home") callback(event);
      });
      subscriptions.push(off);
      return off;
    },
  };
}

/** Opt in once after `playdrop.init()`. A missing or failed controller bridge keeps keyboard/touch. */
export function startControllerInput(
  device: unknown,
  game: string,
): ControllerInputDevice | null {
  const controller = getControllerInputDevice(device);
  if (!controller) {
    if (device)
      console.warn(
        `[${game}] this PlayDrop SDK has no controller input; keyboard and touch remain`,
      );
    return null;
  }
  controller.enableControllerInput().catch((error: unknown) => {
    console.warn(
      `[${game}] controller input unavailable; keyboard and touch remain`,
      error,
    );
  });
  return controller;
}

/** Coalesce ordered SDK presses between samples, at most one per button per sample.
 * Holds/axes still come from the unmodified snapshot. Clear on every context stop.
 * A new assignment or stop must observe neutral before events become eligible. */
export class ButtonEdges {
  private pending = new Set<number>();
  private sampled = new Set<number>();
  private key = "";
  private armed = false;
  private off: (() => void) | undefined;
  private offAssignment: (() => void) | undefined;
  constructor(device: ControllerInputDevice | null, private eligible: () => boolean) {
    this.off = device?.onButton(event => {
      const index = ["south", "east", "west", "north", "leftShoulder", "rightShoulder", "leftTrigger", "rightTrigger", "select", "menu", "leftStickPress", "rightStickPress", "dpadUp", "dpadDown", "dpadLeft", "dpadRight", "home"].indexOf(event.button);
      if (!event.pressed || event.playerIndex !== 0 || index < 0 || index === 9 || index === 16) return;
      let pad: ControllerPad | null = null;
      try { pad = device?.gamepad(0) ?? null; } catch { /* unavailable */ }
      if (!this.eligible() || !pad?.connected || pad.key !== this.key) { this.clear(); return; }
      if (this.armed) this.pending.add(index);
    });
    const api = device as Partial<PlaydropSDK["device"]> | null;
    const changes = device?.onAssignmentChange
      ? [device.onAssignmentChange(() => this.clear())]
      : [api?.onLocalPlayersChange?.(() => this.clear()), api?.onControllerChange?.(() => this.clear())];
    this.offAssignment = () => changes.forEach(off => off?.());
    globalThis.addEventListener?.("pagehide", () => this.dispose(), { once: true });
  }
  clear() { this.pending.clear(); this.armed = false; }
  sample(pad: Pick<ControllerPad, "key" | "connected" | "axes" | "buttons"> | null | undefined, enabled = true): ReadonlySet<number> {
    if (!enabled || !this.eligible() || !pad?.connected || pad.key !== this.key) {
      this.clear(); this.key = pad?.key ?? "";
    }
    this.sampled.clear();
    for (const index of this.pending) this.sampled.add(index);
    this.pending.clear();
    let neutral = true;
    if (pad) {
      for (let i = 0; i < pad.buttons.length; i++) if (i !== 9 && i !== 16 && (pad.buttons[i].pressed || pad.buttons[i].value > 0.2)) neutral = false;
      for (const axis of pad.axes) if (Math.abs(axis) > 0.16) neutral = false;
    }
    if (enabled && this.eligible() && pad?.connected && neutral) this.armed = true;
    // Reused until the next sample; the input loop consumes it synchronously.
    return this.sampled;
  }
  dispose() { this.offAssignment?.(); this.offAssignment = undefined; this.off?.(); this.off = undefined; this.clear(); }
}
