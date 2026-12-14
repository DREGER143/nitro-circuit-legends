// Separate entry point so WebGPU-only templates keep their original renderer and bundle bytes.
import { ACESFilmicToneMapping, SRGBColorSpace, UnsignedByteType } from "three";
import Renderer from "three/src/renderers/common/Renderer.js";
import StandardNodeLibrary from "three/src/renderers/webgpu/nodes/StandardNodeLibrary.js";
import WebGLBackend from "three/src/renderers/webgl-fallback/WebGLBackend.js";
import { waitForHostedLoader } from "../kit/hosted-loader.mjs";
import { createWebGPURenderer as createPrimary, KIT_TONE_MAPPING_EXPOSURE, type KitRenderer } from "./renderer";

export function createWebGLBackend(): WebGLBackend {
  return new WebGLBackend();
}

/**
 * Whether this WebGL 2 context can draw the renderer's default half-float output target: it must be colour-renderable
 * (EXT_color_buffer_float or EXT_color_buffer_half_float) and, with antialias, take three's 4 samples.
 */
export function halfFloatOutput(gl: WebGL2RenderingContext, antialias: boolean): boolean {
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return false;
  if (!antialias) return true;
  const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array | null;
  return !!samples && Array.prototype.some.call(samples, (count: number) => count >= 4);
}

type Options = NonNullable<Parameters<typeof createPrimary>[1]> & {
  getFallback?: () => WebGLBackend;
  primary?: false;
  /** With `getFallback`: how long the WebGPU start (adapter, device, first queued work) may take. Default 4000 ms. */
  startTimeoutMs?: number;
};

/**
 * The host fails a start that sends no ready within 15 s of init, so WebGL 2, the scene and its warm-up must fit in
 * what is left. A healthy device starts in well under a second; a Windows Intel driver that stalls never finishes.
 */
export const KIT_WEBGPU_START_TIMEOUT_MS = 4000;
/** The device-lost check always gets this long, so a healthy but slow start is not mistaken for a stall. */
const MIN_FIRST_WORK_MS = 1000;

const STALLED = Symbol("stalled");

/** Resolves with the work's result, or STALLED once `ms` passed. The work keeps running; `late` gets what it returns. */
export function withinTime<T>(work: Promise<T>, ms: number, late?: (value: T) => void): Promise<T | typeof STALLED> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stalled = false;
  const deadline = new Promise<typeof STALLED>(resolve => { timer = setTimeout(() => { stalled = true; resolve(STALLED); }, ms); });
  work.then(value => { if (stalled) late?.(value); }, () => undefined);
  return Promise.race([work, deadline]).finally(() => clearTimeout(timer));
}

function discard(renderer: KitRenderer | null | undefined): void {
  if (!renderer) return;
  try { renderer.dispose?.(); } catch { /* a lost or stalled device has nothing left to release */ }
  (renderer.domElement as HTMLCanvasElement | undefined)?.remove?.();
}

/** Cancellation (an aborted loader or a page that left) stays an error; it is not a reason to change renderer. */
function cancelled(error: unknown, options: Options): boolean {
  return options.loader?.signal?.aborted === true || (error instanceof Error && error.name === "AbortError");
}

/**
 * Whether the primary device was lost before the game could draw with it (a driver reset during start-up). Waits for
 * the GPU to finish the start-up work already queued, so a loss reported in that time is seen here.
 */
/** The part of a GPUDevice this check reads (structural, so templates need no WebGPU type package). */
type StartupDevice = { lost?: Promise<unknown>; queue?: { onSubmittedWorkDone?: () => Promise<unknown> } };

export async function lostBeforeFirstFrame(device: StartupDevice | undefined): Promise<boolean> {
  if (!device?.lost) return false;
  let lost = false;
  device.lost.then(() => { lost = true; }, () => undefined);
  try {
    await device.queue?.onSubmittedWorkDone?.();
  } catch {
    return true;
  }
  return lost;
}

/** Validation errors in this first window mean the default render pass cannot draw (an invalid swap-chain texture). */
export const KIT_WEBGPU_WATCH_MS = 10_000;

/** Validation messages of a frame that cannot be drawn (Dawn/ANGLE wording seen on FRONTLINE, Dec 2026). */
const CANVAS_FRAME_ERROR = /Invalid Texture|Invalid TextureView|colorAttachments|getCurrentTexture|BeginRenderPass/i;

/** The part of a GPUDevice the after-start watch reads. */
type WatchedDevice = StartupDevice & {
  addEventListener?: (type: "uncapturederror", listener: (event: { error?: { constructor?: { name?: string }; message?: string } }) => void) => void;
  removeEventListener?: (type: "uncapturederror", listener: (event: never) => void) => void;
};

/**
 * Calls `fail` once when a WebGPU device that started fine stops drawing: a loss for any reason but "destroyed" (the
 * game or kit released it), or an uncaptured validation error in the first `watchMs`. Seen on Windows Intel drivers
 * (ANGLE D3D11): the canvas texture comes back invalid and the device is then lost, leaving a blank scene under the
 * HUD of a game that already reported ready. Returns a stop function.
 */
export function watchAfterStart(device: WatchedDevice | undefined, fail: (reason: string) => void, watchMs = KIT_WEBGPU_WATCH_MS): () => void {
  if (!device) return () => undefined;
  let done = false;
  const once = (reason: string) => { if (done) return; done = true; stop(); fail(reason); };
  const onError = (event: { error?: { constructor?: { name?: string }; message?: string } }) => {
    const error = event?.error;
    // Only errors that mean the frame itself cannot be drawn: the canvas texture or the default pass that writes it.
    // A game's own validation bug elsewhere (or out of memory) is not a reason to change renderer.
    const message = String(error?.message ?? "");
    if (error?.constructor?.name === "GPUOutOfMemoryError" || !CANVAS_FRAME_ERROR.test(message)) return;
    once(`validation: ${message.slice(0, 160)}`);
  };
  device.addEventListener?.("uncapturederror", onError);
  const timer = setTimeout(() => device.removeEventListener?.("uncapturederror", onError as never), watchMs);
  function stop(): void {
    clearTimeout(timer);
    device!.removeEventListener?.("uncapturederror", onError as never);
  }
  device.lost?.then(info => {
    const reason = (info as { reason?: string } | undefined)?.reason;
    if (reason === "destroyed") { done = true; stop(); return; }
    once(`lost: ${String((info as { message?: string } | undefined)?.message ?? reason ?? "unknown").slice(0, 160)}`);
  }, () => undefined);
  return () => { done = true; stop(); };
}

/** A page event and a warning: the game (or a later SDK diagnostic) can count games that changed renderer mid-play. */
function reportFallback(reason: string, error: unknown): void {
  try {
    globalThis.dispatchEvent?.(new CustomEvent("kit3d:webgpu-lost-after-start", { detail: { reason, swapped: error === null } }));
  } catch { /* no DOM events (tests) */ }
}

/**
 * The WebGL 2 canvas takes the WebGPU canvas's place, look and attributes, so layout and drawing order do not change.
 * The old element stays in the page, transparent and laid exactly over it, as the game's input surface: listeners,
 * pointer lock, focus, cursor and every `event.target === canvas` check the game made with it keep working.
 */
export function takeCanvasPlace(old: HTMLCanvasElement, canvas: HTMLCanvasElement): () => void {
  for (const { name, value } of Array.from(old.attributes)) if (name !== "id" && name !== "width" && name !== "height") canvas.setAttribute(name, value);
  canvas.dataset.backend = "webgl2";
  old.dataset.backend = "webgl2";
  canvas.setAttribute("aria-hidden", "true");
  try { (old.getContext("webgpu") as unknown as { unconfigure?: () => void } | null)?.unconfigure?.(); } catch { /* already gone */ }
  old.before(canvas);
  const place = () => {
    Object.assign(old.style, {
      position: "absolute", left: `${canvas.offsetLeft}px`, top: `${canvas.offsetTop}px`, right: "auto", bottom: "auto",
      width: `${canvas.offsetWidth}px`, height: `${canvas.offsetHeight}px`, margin: "0", opacity: "0",
    });
  };
  place();
  const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
  observer?.observe(canvas);
  globalThis.addEventListener?.("resize", place);
  return () => {
    observer?.disconnect();
    globalThis.removeEventListener?.("resize", place);
    canvas.remove();
  };
}

/**
 * Moves a started WebGPU renderer to WebGL 2 in place: the game keeps its renderer object, scene, frame loop and
 * input. Frames drawn while WebGL 2 starts are skipped. Settings the WebGL 2 tier differs on are applied as in the
 * fallback start: no shadow map, an 8-bit output target where half-float cannot be drawn.
 */
export async function swapToWebGL(renderer: KitRenderer, backend: WebGLBackend, antialias: boolean): Promise<void> {
  const target = renderer._canvasTarget;
  const old = renderer.domElement as HTMLCanvasElement;
  const canvas = (backend as unknown as { getDomElement(): HTMLCanvasElement }).getDomElement();
  canvas.width = old.width;
  canvas.height = old.height;
  const own = { render: Object.getOwnPropertyDescriptor(renderer, "render"), clear: Object.getOwnPropertyDescriptor(renderer, "clear") };
  Object.assign(renderer, { render: () => undefined, clear: () => undefined });
  try {
    try { renderer.backend?.device?.destroy?.(); } catch { /* already lost */ }
    target.domElement = canvas;
    renderer.backend = backend;
    renderer._initialized = false;
    renderer._initPromise = null;
    renderer._isDeviceLost = false;
    renderer._frameBufferTarget = null;
    renderer.shadowMap.enabled = false;
    await renderer.init();
    const gl = (backend as unknown as { gl?: WebGL2RenderingContext }).gl;
    if (gl && !halfFloatOutput(gl, antialias)) Object.assign(renderer, { _outputBufferType: UnsignedByteType });
    renderer._animation?.stop?.();
  } finally {
    for (const key of ["render", "clear"] as const) {
      if (own[key]) Object.defineProperty(renderer, key, own[key]!);
      else delete renderer[key];
    }
  }
  renderer._isDeviceLost = false;
  // The game keeps seeing its own element (pointer-lock and target checks); its size and removal follow the new one.
  const release = old.parentNode ? takeCanvasPlace(old, canvas) : () => canvas.remove();
  Object.defineProperty(renderer, "domElement", { configurable: true, get: () => old });
  for (const name of ["width", "height"] as const)
    Object.defineProperty(old, name, { configurable: true, get: () => canvas[name], set: (value: number) => { canvas[name] = value; } });
  const remove = old.remove.bind(old);
  Object.defineProperty(old, "remove", { configurable: true, value: () => { release(); remove(); } });
}

/**
 * Watches a started WebGPU renderer and moves it to WebGL 2 when it fails. While the kit can still switch, a WebGPU
 * device loss is the kit's: the game's `renderer.onDeviceLost` (which may show "reload" or fail the game) only hears
 * it when WebGL 2 could not take over, and WebGL context losses afterwards. Disposing the renderer ends the watch.
 */
export function switchOnFailure(renderer: KitRenderer, getFallback: () => WebGLBackend, antialias: boolean): void {
  let owned = true;
  let handler: (info: unknown) => void = renderer.onDeviceLost;
  Object.defineProperty(renderer, "onDeviceLost", {
    configurable: true,
    // The handler is captured when read: a template that chains (`const previous = renderer.onDeviceLost; renderer.
    // onDeviceLost = info => { previous.call(this, info); ... }`) must reach the handler before its own, not itself.
    get: () => {
      const current = handler;
      return (info: { api?: string } | undefined) => { if (!(owned && info?.api === "WebGPU")) current.call(renderer, info); };
    },
    set: (value: (info: unknown) => void) => { handler = value; },
  });
  const stop = watchAfterStart(renderer.backend?.device, reason => {
    console.warn(`[kit3d] WebGPU failed after start (${reason}); switching to WebGL 2.`);
    void (async () => swapToWebGL(renderer, getFallback(), antialias))().then(
      () => reportFallback(reason, null),
      error => {
        console.error("[kit3d] WebGL 2 could not take over.", error);
        reportFallback(reason, error);
        owned = false;
        handler.call(renderer, { api: "WebGPU", message: reason, reason: null });
      });
  });
  const dispose = renderer.dispose;
  renderer.dispose = function (...args: unknown[]) { owned = false; stop(); return dispose.apply(this, args); };
}

/**
 * Preserve the primary renderer's setup. WebGPU that cannot start selects the optional WebGL 2 factory: a missing API
 * or adapter, a device that cannot be created (`requestDevice` rejects or throws, common with Windows drivers) or a
 * device lost before the first frame. With a fallback the WebGPU start is also time-boxed (`startTimeoutMs`): some
 * Windows Intel drivers hand out an adapter whose device or first queued work never completes, and the game would
 * never report ready. `primary: false` (with `getFallback`) starts WebGL 2 directly, e.g. after a template declined
 * a software WebGPU adapter. After a WebGPU start the device stays watched (`watchAfterStart`): a later loss or an
 * early validation error moves the same renderer object to WebGL 2 (`swapToWebGL`).
 */
export async function createWebGPURenderer(container: HTMLElement, options: Options = {}): Promise<KitRenderer> {
  let loader = options.loader;
  if (options.primary !== false || !options.getFallback) {
    if (!options.getFallback) return createPrimary(container, options);
    // The host loader wait (up to 4 s on WebKit) is not a GPU stall: finish it before the clock starts.
    await waitForHostedLoader(options.loader);
    loader = { ...options.loader, timeoutMs: 0 };
    const limit = options.startTimeoutMs ?? KIT_WEBGPU_START_TIMEOUT_MS;
    const started = Date.now();
    let primary: KitRenderer | typeof STALLED | null;
    try {
      // A renderer that arrives after the deadline is released: the game already continues on WebGL 2.
      primary = await withinTime(createPrimary(container, { ...options, loader }), limit, discard);
    } catch (error) {
      if (cancelled(error, options)) throw error;
      console.warn("[kit3d] WebGPU could not start; using WebGL 2.", error);
      primary = null;
    }
    if (primary === STALLED) {
      console.warn(`[kit3d] WebGPU did not start within ${limit} ms; using WebGL 2.`);
      primary = null;
    }
    if (primary) {
      const lost = await withinTime(lostBeforeFirstFrame(primary.backend?.device), Math.max(MIN_FIRST_WORK_MS, limit - (Date.now() - started)));
      if (lost === false) {
        switchOnFailure(primary, options.getFallback, options.antialias === true);
        return primary;
      }
      console.warn(lost === STALLED
        ? `[kit3d] The WebGPU device did not finish its start-up work within ${limit} ms; using WebGL 2.`
        : "[kit3d] The WebGPU device was lost during start-up; using WebGL 2.");
      discard(primary);
    }
  }

  // Reached only with a fallback factory: without one every primary outcome above returned or threw.
  if (!options.getFallback) throw new Error("This game needs WebGPU or WebGL 2. Enable graphics acceleration or try another browser.");
  await waitForHostedLoader(loader);
  const backend = options.getFallback();
  const renderer = new Renderer(backend, { antialias: options.antialias });
  renderer.library = new StandardNodeLibrary();
  Object.assign(renderer, { isWebGPURenderer: true });
  renderer.info.autoReset = false;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = KIT_TONE_MAPPING_EXPOSURE;
  // The low tier uses direct light and skips shadow passes.
  const canvas = renderer.domElement as HTMLCanvasElement;
  try {
    await renderer.init();
  } catch (error) {
    // r183 keeps the result of getContext("webgl2") before initializing its GL modules: null means no WebGL 2.
    if (!(backend as unknown as { gl?: WebGL2RenderingContext | null }).gl)
      throw new Error("This game needs WebGPU or WebGL 2. Enable graphics acceleration or try another browser.");
    throw error;
  }
  // Where the default half-float target cannot be drawn (or multisampled), an 8-bit one can on every WebGL 2 context.
  // r183 allocates that target on the first compile or render, so choosing here is in time.
  const gl = (backend as unknown as { gl?: WebGL2RenderingContext }).gl;
  if (gl && !halfFloatOutput(gl, options.antialias === true)) Object.assign(renderer, { _outputBufferType: UnsignedByteType });
  (renderer as KitRenderer)._animation.stop();
  Object.assign(canvas.style, { display: "block", width: "100%", height: "100%" });
  container.appendChild(canvas);
  return renderer;
}
