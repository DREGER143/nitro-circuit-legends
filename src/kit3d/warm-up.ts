/** kit3d/warm-up.ts — the loading step that asks for every shader pipeline at once (see the three.js scaffold). */
import { Bone, BoxGeometry, BufferAttribute, Group, Mesh, Skeleton, SkinnedMesh, type Camera, type Material, type Object3D, type RenderTarget, type Scene } from "three";
import { paintGeometry, type MaterialSet } from "./materials";
import { pipelineCount } from "./renderer";

type CompilingRenderer = {
  compileAsync(scene: Scene, camera: Camera): Promise<void>;
  getRenderTarget(): RenderTarget | null;
  getActiveCubeFace?(): number;
  getActiveMipmapLevel?(): number;
  setRenderTarget(target: RenderTarget | null, face?: number, mip?: number): void;
};

/** `timedOut`: the pipelines were still building at the time limit; the game continues and they finish in play. */
export interface WarmUpResult { requested: number; ms: number; timedOut?: boolean }

/**
 * How long a warm-up may hold the loading screen. The host fails a start without ready 15 s after init, so this stays
 * well inside it. Some Windows Intel drivers never finish an asynchronous pipeline build; waiting would never end.
 */
export const KIT_WARM_UP_TIMEOUT_MS = 7000;
export interface WarmUpOptions { timeoutMs?: number }

/**
 * Asks for every shader pipeline `scene` can need, all at once and without blocking the page.
 *
 * Safari's engine (Safari, the Mac and iOS apps, every iOS browser) builds WebGPU pipelines one at a time. The
 * PlayDrop loader builds them in parallel, but only for requests that are in flight together. In pinned three
 * 0.183.2 one `compileAsync` call has them all in flight; a plain first `render` asks one by one and blocks on each.
 *
 * Call it behind the loading screen, after the scene is built and sized and before the first `render`, and again
 * before showing a level that adds materials. Hidden and culled objects are included for the call, so add pooled
 * objects (enemies, effects, pickups) to the scene first. A failure must never stop the game: the first frame
 * builds whatever is missing. After `timeoutMs` (default `KIT_WARM_UP_TIMEOUT_MS`) it stops waiting and resolves with
 * `timedOut: true`; the builds already asked for keep going.
 */
export async function warmUpPipelines(renderer: unknown, scene: Scene, camera: Camera, options: WarmUpOptions = {}): Promise<WarmUpResult> {
  const started = performance.now();
  const target = renderer as CompilingRenderer & { _getFrameBufferTarget?: () => RenderTarget | null };
  const before = pipelineCount(renderer);
  const restore: [Object3D, boolean, boolean][] = [];
  const frameTarget = target._getFrameBufferTarget?.();
  if (!frameTarget) throw new Error("The kit requires the renderer's frame buffer target");
  const previousTarget = target.getRenderTarget();
  const face = target.getActiveCubeFace?.() ?? 0;
  const mip = target.getActiveMipmapLevel?.() ?? 0;
  const limit = options.timeoutMs ?? KIT_WARM_UP_TIMEOUT_MS;
  let timedOut = false;
  try {
    scene.traverse(object => {
      restore.push([object, object.visible, object.frustumCulled]);
      object.visible = true;
      object.frustumCulled = false;
    });
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    target.setRenderTarget(frameTarget);
    if (target.getRenderTarget() !== frameTarget) throw new Error("Frame buffer target did not bind");
    trace("compile", { targetMatched: true, staged: restore.length, hidden: restore.filter(([, visible]) => !visible).length });
    // three restores its own state before it awaits the builds, so leaving the wait early is safe.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const compiling = (async () => { await target.compileAsync(scene, camera); return "built" as const; })();
    const deadline = new Promise<"stalled">(resolve => { timer = setTimeout(() => resolve("stalled"), limit); });
    try {
      timedOut = (await Promise.race([compiling, deadline])) === "stalled";
    } finally {
      clearTimeout(timer);
    }
    if (timedOut) {
      compiling.catch(() => undefined);
      console.warn(`[kit3d] Shader pipelines were still building after ${limit} ms; starting without waiting for them.`);
      trace("timeout", { limitMs: limit });
    }
  } finally {
    try {
      if (face === 0 && mip === 0) target.setRenderTarget(previousTarget);
      else target.setRenderTarget(previousTarget, face, mip);
    } finally {
      for (const [object, visible, culled] of restore) {
        object.visible = visible;
        object.frustumCulled = culled;
      }
    }
    trace("restore", { restored: target.getRenderTarget() === previousTarget
      && restore.every(([object, visible, culled]) => object.visible === visible && object.frustumCulled === culled) });
  }
  const result: WarmUpResult = { requested: pipelineCount(renderer) - before, ms: Math.round(performance.now() - started) };
  if (timedOut) result.timedOut = true;
  return result;
}

/**
 * One frame with every object shown and nothing culled, behind the loading screen and after `warmUpPipelines`:
 * every geometry and texture is uploaded now, the shadow pass and the output pass get their pipelines, and no
 * district, vehicle class or pooled effect costs an upload the first time it comes into view during play.
 * Render the real first frame after it. A failure must never stop the game.
 */
export function uploadScene(renderer: { render(scene: Scene, camera: Camera): void }, scene: Scene, camera: Camera): void {
  const restore: [Object3D, boolean, boolean][] = [];
  try {
    scene.traverse(object => {
      restore.push([object, object.visible, object.frustumCulled]);
      object.visible = true;
      object.frustumCulled = false;
    });
    renderer.render(scene, camera);
  } finally {
    for (const [object, visible, culled] of restore) {
      object.visible = visible;
      object.frustumCulled = culled;
    }
  }
}

/** One loading step, after every launch pool is attached. The caller reports host ready after it resolves. */
export async function warmUpScene(renderer: { render(scene: Scene, camera: Camera): void }, scene: Scene, camera: Camera, options: WarmUpOptions = {}): Promise<WarmUpResult> {
  const result = await warmUpPipelines(renderer, scene, camera, options);
  uploadScene(renderer, scene, camera);
  trace("frame", {});
  return result;
}

function trace(phase: string, observation: Record<string, number | boolean>): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("playdrop:kit-warmup", { detail: { phase, ...observation } }));
}

/** Prime the same solid, two-sided blended and skinned passes even when a game disables
 * every actor that uses one of them. Only this small fixture is shared across configurations.
 * The avatar's atlas material and rig size match the real actor. No skin is fetched to warm it. */
export function materialWarmupFixture(materials: MaterialSet, avatarMaterial: Material, boneCount: number) {
  const group = new Group();
  const geometry = paintGeometry(new BoxGeometry(0.01, 0.01, 0.01));
  group.add(new Mesh(geometry, materials.lit), new Mesh(geometry, materials.unlitAlpha));
  const rigGeometry = geometry.clone();
  rigGeometry.deleteAttribute("color");
  const count = rigGeometry.attributes.position.count;
  rigGeometry.setAttribute("skinIndex", new BufferAttribute(new Uint16Array(count * 4), 4));
  const weights = new Float32Array(count * 4);
  for (let i = 0; i < weights.length; i += 4) weights[i] = 1;
  rigGeometry.setAttribute("skinWeight", new BufferAttribute(weights, 4));
  const skeleton = new Skeleton(Array.from({ length: boneCount }, () => new Bone()));
  const actor = new SkinnedMesh(rigGeometry, avatarMaterial);
  actor.bind(skeleton);
  actor.castShadow = actor.receiveShadow = true;
  group.add(actor);
  return { group, dispose() {
    group.removeFromParent();
    geometry.dispose(); rigGeometry.dispose(); skeleton.dispose();
  } };
}
