/**
 * kit3d/renderer.ts — the WebGPU renderer every three.js template creates, set up one way.
 *
 * One three.js version (0.183.2, the one the PlayDrop SDK ships), the WebGPU backend only (no WebGL fallback is
 * bundled by this entry point; the opt-in entry is ./webgl), ACES tone mapping, sRGB output, one soft shadow map.
 * These settings are part of the shader text of every material, so a template never changes them.
 */
import { ACESFilmicToneMapping, PCFSoftShadowMap, SRGBColorSpace } from "three";
// Deep imports from the `three/src` tree so the bundler tree-shakes the WebGL backend completely.
import Renderer from "three/src/renderers/common/Renderer.js";
import WebGPUBackend from "three/src/renderers/webgpu/WebGPUBackend.js";
import StandardNodeLibrary from "three/src/renderers/webgpu/nodes/StandardNodeLibrary.js";
import WGSLNodeBuilder from "three/src/renderers/webgpu/nodes/WGSLNodeBuilder.js";
import { drawingBufferSize, isMobileSurface } from "./budget";

import { waitForHostedLoader, type HostedLoaderOptions } from "../kit/hosted-loader.mjs";

export const KIT_THREE_VERSION = "0.183.2";
export const KIT_TONE_MAPPING_EXPOSURE = 1.08;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type KitRenderer = any;

/**
 * three 0.183.2 names a buffer uniform (the bone matrices of a skinned mesh) after a global counter of every node
 * created so far: `NodeBuffer_6235`. That number moves with whatever a game built before its first character, so
 * the same skinned shader had a different text in every game and Safari's engine could never reuse it (measured:
 * the only texts that differed between the city's default game, its examples and its levels). Here the name comes
 * from the buffer's order inside its own shader instead, like three's own `nodeUniform0, 1, 2`.
 */
function stableBufferNames(): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const builder = WGSLNodeBuilder.prototype as any;
  if (builder.__kitStableBufferNames) return;
  builder.__kitStableBufferNames = true;
  const original = builder.getUniformFromNode;
  builder.getUniformFromNode = function (node: unknown, type: string, shaderStage: string, name: string | null = null) {
    if (name === null && (type === "buffer" || type === "storageBuffer" || type === "indirectStorageBuffer")) {
      const names: Map<unknown, string> = (this.__kitBufferNames ??= new Map());
      name = names.get(node) ?? null;
      if (name === null) {
        name = `NodeBuffer_k${names.size}`;
        names.set(node, name);
      }
    }
    return original.call(this, node, type, shaderStage, name);
  };
}

/** Throws when the browser has no WebGPU: the template reports that through `host.error`. */
export async function createWebGPURenderer(container: HTMLElement, options: { antialias?: boolean; loader?: HostedLoaderOptions } = {}): Promise<KitRenderer> {
  const nav = typeof navigator !== "undefined" ? (navigator as Navigator & { gpu?: GPU }) : undefined;
  if (!nav?.gpu) throw new Error("WebGPU is not available in this browser.");
  const adapter = await nav.gpu.requestAdapter({ powerPreference: "high-performance" });
  if (!adapter) throw new Error("Unable to acquire a WebGPU adapter.");

  await waitForHostedLoader(options.loader);
  stableBufferNames();
  // Multisampling is pipeline state, not shader text: a tier may switch it without a new shader.
  const antialias = options.antialias === true;
  const backend = new WebGPUBackend({
    antialias,
    powerPreference: "high-performance",
  } as ConstructorParameters<typeof WebGPUBackend>[0]);
  const renderer = new Renderer(backend, { antialias }) as KitRenderer;
  renderer.library = new StandardNodeLibrary();
  renderer.isWebGPURenderer = true;
  renderer.info.autoReset = false;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = KIT_TONE_MAPPING_EXPOSURE;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  await renderer.init();
  // The template owns the frame loop (fixed step, paced to the budget).
  renderer._animation?.stop?.();

  const canvas = renderer.domElement as HTMLCanvasElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.appendChild(canvas);
  return renderer;
}

/** Sizes the drawing buffer to the container, clamped to the budget. Returns the CSS size for the camera aspect. */
export function resizeToBudget(renderer: KitRenderer, container: HTMLElement): { width: number; height: number } {
  const rect = container.getBoundingClientRect?.();
  const width = Math.max(1, Math.round((rect && rect.width > 0 ? rect.width : container.clientWidth) || window.innerWidth));
  const height = Math.max(1, Math.round((rect && rect.height > 0 ? rect.height : container.clientHeight) || window.innerHeight));
  renderer.setPixelRatio(1);
  // The buffer is counted in device pixels (a phone's 390 CSS pixels are 1170 real ones), then clamped to the budget.
  const ratio = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  const buffer = drawingBufferSize(width * ratio, height * ratio, isMobileSurface());
  renderer.setSize(buffer.width, buffer.height, false);
  return { width, height };
}

/** One frame, with the bookkeeping three does in its own loop (the kit stops that loop). */
export function renderFrame(renderer: KitRenderer, scene: unknown, camera: unknown): void {
  renderer.info?.reset?.();
  const nodeFrame = renderer._nodes?.nodeFrame;
  if (nodeFrame) {
    nodeFrame.update();
    if (renderer.info) renderer.info.frame = nodeFrame.frameId;
  }
  renderer.render(scene, camera);
}

/** Pipelines three has created so far (programs are shared, pipelines are per render object state). */
export function pipelineCount(renderer: KitRenderer): number {
  return (renderer?._pipelines?.caches?.size as number | undefined) ?? 0;
}
