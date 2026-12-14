import { createLifetime } from "./lifetime";
import { observeCorners } from "./host-layout";
import type { PlaydropSDK } from "playdrop-sdk-types";

export interface HostState {
  phase: "preview" | "play" | "editor";
  paused: boolean;
  audioAllowed: boolean;
}

/** Subscribe before exposing controls. Readiness belongs after the designed render. */
export function observeHost(
  sdk: PlaydropSDK | null,
  onChange: (state: HostState) => void,
) {
  const lifetime = createLifetime();
  const state: HostState = {
    phase: sdk?.host.phase ?? "play",
    paused: sdk?.host.isPaused ?? false,
    audioAllowed: sdk?.host.audioAllowed ?? true,
  };
  let readyPhase: HostState["phase"] | null = null;
  let disposed = false;
  const emit = () => {
    if (!disposed && !lifetime.disposed) onChange({ ...state });
  };
  const subscriptions = sdk
    ? [
        observeCorners(sdk, ".readout, #utilities, #resource, #goal, #section-hint, #notice, #drive-hint, #map, #menu > *, #rotate > *, .touch-cluster"),
        sdk.host.onPhaseChange((phase) => {
          if (state.phase !== phase) {
            state.phase = phase;
            readyPhase = null;
          }
          emit();
        }),
        sdk.host.onPause(() => {
          state.paused = true;
          emit();
        }),
        sdk.host.onResume(() => {
          state.paused = false;
          emit();
        }),
        sdk.host.onAudioAllowedChange((allowed) => {
          state.audioAllowed = allowed;
          emit();
        }),
      ]
    : [];

  lifetime.own(() => { disposed = true; subscriptions.splice(0).forEach(off => off()); });
  return {
    get state(): HostState {
      return { ...state };
    },
    rendered(editorUsable = false): void {
      if (disposed || !sdk || readyPhase === state.phase) return;
      if (state.phase === "editor") {
        if (!editorUsable) return;
        sdk.host.editorReady();
      } else sdk.host.ready();
      readyPhase = state.phase;
    },
    dispose(): void {
      lifetime.dispose();
    },
  };
}

/** Standalone solo has no SDK dependency. Embedded PlayDrop supplies host lifecycle only. */
export async function prepareHost(): Promise<PlaydropSDK | null> {
  const lifetime = createLifetime();
  if (window.parent === window && !window.playdrop && !new URLSearchParams(window.location?.search).has("playdrop_channel")) return null;
  if (!window.playdrop) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://assets.playdrop.ai/sdk/playdrop.js";
      script.onload = () => resolve();
      script.onerror = () =>
        reject(new Error("Could not load the PlayDrop host."));
      document.head.append(script);
    });
  }
  if (!window.playdrop) throw new Error("PlayDrop host did not initialize.");
  lifetime.check();
  const sdk = await window.playdrop.init();
  lifetime.check();
  sdk.host?.setLoadingState?.({ status: "loading" });
  return sdk;
}
