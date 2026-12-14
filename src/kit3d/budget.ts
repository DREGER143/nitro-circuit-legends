/**
 * kit3d/budget.ts — the frame and resolution budget of every 3D template, and its quality tiers.
 *
 * Owner rule: 1920x1080 at 60 fps on desktop, 1280x720 at 30 fps on mobile, never above. A tier is chosen once
 * from the surface and the game's `quality` param; nothing in it reaches a shader (resolution, pacing and the
 * shadow map size are render state and uniforms), so every tier builds the same shader texts.
 */
export type QualityTier = "desktop" | "mobile" | "battery";

export interface FrameBudget {
  readonly tier: QualityTier;
  /** Longest and shortest edge of the drawing buffer, in pixels. */
  readonly longEdge: number;
  readonly shortEdge: number;
  readonly fps: 30 | 60;
  /** The one shadow map a template may draw. */
  readonly shadowMapSize: number;
  /** Radius in metres within which a template should keep animated detail (crowds, effects). */
  readonly detailRadius: number;
}

export const FRAME_BUDGETS: Readonly<Record<QualityTier, FrameBudget>> = {
  desktop: { tier: "desktop", longEdge: 1920, shortEdge: 1080, fps: 60, shadowMapSize: 2048, detailRadius: 68 },
  mobile: { tier: "mobile", longEdge: 1280, shortEdge: 720, fps: 30, shadowMapSize: 1024, detailRadius: 52 },
  // A desktop that asked for less: the desktop ceiling with a small shadow map and the phone's detail.
  battery: { tier: "battery", longEdge: 1920, shortEdge: 1080, fps: 60, shadowMapSize: 512, detailRadius: 52 },
};

export function isMobileSurface(): boolean {
  return typeof window !== "undefined" &&
    (window.matchMedia?.("(pointer: coarse)").matches === true ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
}

/** `quality` is the template's param: "auto" follows the surface, "battery" lowers detail on any surface. */
export function selectBudget(quality: string = "auto", mobile = isMobileSurface()): FrameBudget {
  if (mobile) return FRAME_BUDGETS.mobile;
  return quality === "battery" ? FRAME_BUDGETS.battery : FRAME_BUDGETS.desktop;
}

/** Rendering budgets are ceilings, independent of display refresh rate and device pixel ratio. */
export function drawingBufferSize(width: number, height: number, mobile: boolean) {
  const longEdge = mobile ? FRAME_BUDGETS.mobile.longEdge : FRAME_BUDGETS.desktop.longEdge;
  const shortEdge = mobile ? FRAME_BUDGETS.mobile.shortEdge : FRAME_BUDGETS.desktop.shortEdge;
  const scale = Math.min(1, longEdge / Math.max(width, height), shortEdge / Math.min(width, height));
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
}

export function createFramePacer(mobile = isMobileSurface()) {
  const targetFps = mobile ? 30 : 60;
  const interval = 1000 / targetFps;
  let next = 0, nominal = 0;
  let lastCallback = 0, refreshMs = 0;
  return {
    targetFps,
    due(now: number): boolean {
      const delta = now - lastCallback;
      lastCallback = now;
      if (delta > 2 && delta < 42) refreshMs = refreshMs ? refreshMs + 0.03 * (delta - refreshMs) : delta;
      // A callback is on time up to a quarter of a frame early (timestamps are rounded and jitter), but never
      // more than half a refresh early: a quarter of a 30 fps frame is one whole refresh of a 120 Hz panel, and
      // with that much slack every frame of the phone tier sits on the edge between two refreshes.
      const slack = refreshMs ? Math.min(interval / 4, refreshMs / 2) : interval / 4;
      if (now + slack < next) return false;
      if (!next || now - next > interval * 2) next = nominal = now;
      // When the panel's refresh divides the frame (30 fps on 60, 90, 120 or 240 Hz; 60 fps on 60, 120 or
      // 240 Hz), follow the panel's phase slowly: every frame then lasts the same number of refreshes. Locking the
      // first deadline to a late loading callback instead alternates three refreshes and one on a 60 Hz panel.
      // A separate nominal clock keeps a slightly fast panel from raising the cap. On a panel that does not
      // divide the frame (75, 144, 165 Hz) the schedule runs free and the average holds the cap.
      if (refreshMs) {
        const refreshes = Math.round(interval / refreshMs);
        const divides = refreshes >= 1 && Math.abs(interval - refreshes * refreshMs) <= interval * 0.02;
        if (divides || (refreshMs > 15.8 && refreshMs < 17.6)) {
          const reach = Math.min(4, refreshMs / 4);
          next += 0.2 * Math.max(-reach, Math.min(reach, now - next));
        }
      }
      nominal = Math.max(nominal + interval, now - interval);
      next = Math.max(next + interval, nominal - interval * 0.5);
      return true;
    },
    reset(now: number) { next = nominal = now; lastCallback = refreshMs = 0; },
  };
}
