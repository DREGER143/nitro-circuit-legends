// The frame: one renderer, one scene, one material set (created first, before any other material), and one camera per
// view (the whole screen, or two to four panes in a local party). Core places each camera; the track's world brings
// the light, fog and sky; everything in the scene is drawn once per view.
import { PerspectiveCamera, Scene, Vector3, type Object3D } from 'three';
import { createMaterialSet, type MaterialSet } from '../kit3d/materials';
import type { FrameBudget } from '../kit3d/budget';
import { detailBudget } from './detail';
import { renderFrame, resizeToBudget, type KitRenderer } from '../kit3d/renderer';
import { createWebGLBackend, createWebGPURenderer } from '../kit3d/webgl';
import { installCityUniformOrder } from './shader-uniforms';
import type { NameTag, RacerView, ScreenView } from '../seams/race';

/** Rects of 1 to 4 views: one full, two stacked (landscape: side by side), three or four in quarters. */
export function viewRects(n: number, landscape: boolean): ScreenView['rect'][] {
  if (n <= 1) return [{ x: 0, y: 0, w: 1, h: 1 }];
  if (n === 2) return landscape ? [{ x: 0, y: 0, w: 0.5, h: 1 }, { x: 0.5, y: 0, w: 0.5, h: 1 }] : [{ x: 0, y: 0, w: 1, h: 0.5 }, { x: 0, y: 0.5, w: 1, h: 0.5 }];
  return [0, 1, 2, 3].slice(0, n).map(i => ({ x: (i % 2) * 0.5, y: Math.floor(i / 2) * 0.5, w: 0.5, h: 0.5 }));
}

/** A draw record of three's renderer (a RenderObject): the mesh it draws, its own `dispose`, and its bind groups once
 * made (`_bindings`: groups of bindings; a texture's sampler binding holds a `dispose` listener on its texture). */
type DrawRecord = { object: object; dispose(): void; onDispose: () => void;
  _bindings?: { bindings?: { isSampler?: boolean; texture?: object | null; groupNode?: { shared?: boolean } }[] }[] | null };

type TextureData = { data: WeakMap<object, { bindGroups?: Set<object> }> };

/**
 * Takes a record's sampler bindings off their textures. Each record gets its own copy of a texture's sampler, and
 * the copy puts a `dispose` listener on the texture (three 0.183 `Sampler.clone`, the `texture` setter) that the
 * record's own `dispose` does not take off: on a texture every lit material shares (three's DFG_LUT lighting table)
 * those listeners piled up, 205 a course change, each holding a released record. Groups shared by every record are
 * left alone.
 */
function forgetTextures(record: DrawRecord, textures?: TextureData) {
  for (const group of Array.isArray(record._bindings) ? record._bindings : []) {
    const bindings = Array.isArray(group?.bindings) ? group.bindings : [];
    if (bindings[0]?.groupNode?.shared === true) continue;
    for (const binding of bindings) {
      if (!binding?.isSampler || !binding.texture) continue;
      // three also keeps the group on each sampled texture so it can invalidate the group on disposal.
      textures?.data.get(binding.texture)?.bindGroups?.delete(group);
      binding.texture = null;
    }
  }
}

/**
 * Keeps a list of the renderer's draw records as it makes them (three 0.183: `renderer._objects.createRenderObject`),
 * so the frame can let go of the ones whose mesh has left the scene (`releaseDrawRecords`). A record the renderer
 * disposes itself leaves the list. False, and nothing changed, when the renderer does not offer that (another
 * renderer, a three upgrade that renames it: today's behaviour, and tests/frame-release fails).
 */
export function trackDrawRecords(renderer: { _textures?: TextureData; _objects?: { createRenderObject?: (...a: unknown[]) => DrawRecord } } | null | undefined,
  records: Set<DrawRecord>) {
  const objects = renderer?._objects;
  if (!objects || typeof objects.createRenderObject !== 'function') return false;
  const create = objects.createRenderObject.bind(objects);
  objects.createRenderObject = (...args: unknown[]) => {
    const record = create(...args);
    records.add(record);
    const done = record.onDispose;
    record.onDispose = () => {
      records.delete(record);
      done();
      forgetTextures(record, renderer?._textures);
    };
    return record;
  };
  return true;
}

/**
 * Lets go of the draw records whose mesh is no longer in `scene`. three's renderer keeps a record for every mesh it
 * has drawn, held by `dispose` listeners on that mesh's geometry and material, and lets go only when one of those is
 * disposed; our meshes share the kit's material set and pack geometry, so every removed car, driver, effect and
 * world mesh was kept for the page's life (+1.4 MiB a course change in Chrome). A record's own `dispose` takes its
 * listeners off and frees its cache entries; run after the meshes that replace them have been drawn, so the shared
 * pipelines stay in use and no shader is compiled again. Returns the records let go.
 */
export function releaseDrawRecords(scene: Object3D, records: Set<DrawRecord>, pipelines?: { delete?: (record: unknown) => unknown }) {
  const live = new Set<object>();
  scene.traverse(o => { live.add(o); });
  let released = 0;
  // A record's `dispose` also gives back its pipeline, and a pipeline nobody uses is destroyed: kept here, so a shader
  // the next race needs (an effect, a world met again) is never compiled again. Pipelines are few (one per shader).
  const giveBack = pipelines?.delete;
  if (pipelines && typeof giveBack === 'function') pipelines.delete = () => undefined;
  try {
    for (const record of [...records]) {
      if (live.has(record.object)) continue;
      record.dispose();
      records.delete(record);
      released++;
    }
  } finally {
    if (pipelines && typeof giveBack === 'function') pipelines.delete = giveBack;
  }
  return released;
}

export class Frame {
  readonly scene = new Scene();
  readonly materials: MaterialSet;
  private cameras: PerspectiveCamera[] = [];
  size = { width: 1, height: 1 };
  private v = new Vector3();

  private constructor(readonly renderer: KitRenderer, readonly container: HTMLElement, readonly budget: FrameBudget) {
    this.materials = createMaterialSet();
    this.resize();
    // The renderer's records from the start (the warm-up's included), when it is ready by now; else at the first draw.
    this.beforeDraw();
  }

  static async create(container: HTMLElement, quality = 'auto'): Promise<Frame> {
    const budget = detailBudget(quality);
    // WebGPU first; a browser without a WebGPU adapter gets the WebGL 2 backend and still races.
    // Before the first renderer: shared shaders in the city's uniform order (byte-identical texts, cached pipelines).
    installCityUniformOrder();
    const renderer = await createWebGPURenderer(container, { antialias: budget.tier === 'desktop', getFallback: createWebGLBackend });
    return new Frame(renderer, container, budget);
  }

  get tier(): 'desktop' | 'mobile' {
    return this.budget.tier === 'mobile' ? 'mobile' : 'desktop';
  }

  /** Share of the budget's buffer edge drawn (the frame guard lowers it on a device that cannot keep up). */
  private renderScale = 1;

  /** Draws into a smaller (or the full) buffer; the canvas keeps its size on screen. */
  setRenderScale(scale: number) {
    const next = Math.max(0.25, Math.min(1, scale));
    if (next === this.renderScale) return;
    this.renderScale = next;
    this.resize();
  }

  get scale() {
    return this.renderScale;
  }

  resize() {
    this.size = resizeToBudget(this.renderer, this.container);
    if (this.renderScale < 1) {
      const canvas = this.renderer.domElement as HTMLCanvasElement;
      this.renderer.setSize(Math.max(1, Math.round(canvas.width * this.renderScale)), Math.max(1, Math.round(canvas.height * this.renderScale)), false);
    }
  }

  get landscape() {
    return this.size.width >= this.size.height;
  }

  camera(i: number) {
    return (this.cameras[i] ??= new PerspectiveCamera(64, 1, 0.1, 2600));
  }

  /** Projects people's heads into a view as name tags. */
  tags(view: ScreenView, index: number, racers: readonly RacerView[], head: (seat: number, out: Vector3) => Vector3 | null, out: NameTag[] = []): NameTag[] {
    const cam = this.camera(index);
    let n = 0;
    for (const r of racers) {
      if (r.kind === 'cpu' || r.seat === view.seat || !r.name) continue;
      if (!head(r.seat, this.v)) continue;
      this.v.y += 0.45;
      const dist = this.v.distanceTo(cam.position);
      this.v.project(cam);
      if (this.v.z > 1 || Math.abs(this.v.x) > 1.05 || Math.abs(this.v.y) > 1.05) continue;
      const tag = (out[n++] ??= { seat: 0, x: 0, y: 0, scale: 0 });
      tag.seat = r.seat;
      tag.x = (this.v.x + 1) / 2;
      tag.y = (1 - this.v.y) / 2;
      tag.scale = Math.max(0, Math.min(1, 14 / Math.max(1, dist)));
    }
    out.length = n;
    return out;
  }

  /** Places each view's camera (also used for tags before drawing). */
  place(views: readonly ScreenView[]) {
    views.forEach((v, i) => {
      const cam = this.camera(i);
      cam.aspect = (v.rect.w * this.size.width) / Math.max(1, v.rect.h * this.size.height);
      if (cam.fov !== v.camera.fov) cam.fov = v.camera.fov;
      cam.position.set(v.camera.x, v.camera.y, v.camera.z);
      cam.lookAt(v.camera.tx, v.camera.ty, v.camera.tz);
      if (v.camera.roll) cam.rotateZ(v.camera.roll);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
    });
  }

  /** Draws every view; `beforeView` runs before each (effects facing that camera). Viewports are in buffer pixels. */
  render(views: readonly ScreenView[], beforeView: (index: number, camera: PerspectiveCamera) => void) {
    const r = this.renderer;
    const W = r.domElement.width, H = r.domElement.height;
    this.beforeDraw();
    if (views.length === 1) {
      beforeView(0, this.camera(0));
      r.setScissorTest(false);
      r.setViewport(0, 0, W, H);
      renderFrame(r, this.scene, this.camera(0));
      this.afterDraw();
      return;
    }
    // Each view is a whole frame for three's node system (per-frame uniforms, skinning, batches), drawn into its rect;
    // the counts of every view are summed so the frame's draws and triangles stay true.
    r.setScissorTest(true);
    let calls = 0, triangles = 0;
    views.forEach((v, i) => {
      beforeView(i, this.camera(i));
      const x = v.rect.x * W, w = v.rect.w * W, h = v.rect.h * H, y = v.rect.y * H;
      r.setViewport(x, y, w, h);
      r.setScissor(x, y, w, h);
      renderFrame(r, this.scene, this.camera(i));
      calls += r.info?.render?.drawCalls ?? 0;
      triangles += r.info?.render?.triangles ?? 0;
    });
    r.setScissorTest(false);
    if (r.info?.render) {
      r.info.render.drawCalls = calls;
      r.info.render.triangles = triangles;
    }
    this.afterDraw();
  }

  /**
   * Forgets the renderer's per-mesh draw records. three's renderer keeps a record (its RenderObjects cache) for every
   * mesh it has drawn and drops it only when that mesh's geometry or material is disposed; our meshes share the
   * kit's material set and pack geometry, so a removed car, driver, effect or world mesh would be kept for the life
   * of the page (+1.4 MiB a course change, measured). Call once per race start: two drawn frames later (the new
   * race's meshes drawn, a replaced world built), the records of meshes no longer in the scene are let go
   * (`releaseDrawRecords`).
   */
  release() {
    this.releaseIn = 2;
  }

  /** The renderer's draw records known to the frame (`trackDrawRecords`), and frames drawn until the next release. */
  private records = new Set<DrawRecord>();
  private tracking = false;
  private releaseIn = 0;
  /** Records let go by the last release (the gates read it). */
  released = 0;

  /** Before a frame is drawn: track the renderer's records from its very first draw (the title's world and cars
   * included), as soon as the renderer offers them. */
  private beforeDraw() {
    if (!this.tracking) this.tracking = trackDrawRecords(this.renderer, this.records);
  }

  /** After a frame is drawn: run a pending release. */
  private afterDraw() {
    if (this.releaseIn > 0 && --this.releaseIn === 0) this.released = releaseDrawRecords(this.scene, this.records, this.renderer?._pipelines);
  }

  dispose() {
    this.materials.dispose();
    this.renderer.dispose?.();
    this.renderer.domElement?.remove();
  }
}
