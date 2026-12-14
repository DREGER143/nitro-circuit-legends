/**
 * kit3d/avatar.ts — the avatar loader of every 3D template: the official `@playdrop/avatar` humanoid, used the
 * way the package intends, made cheap enough for a crowd.
 *
 * - Skins are `playdrop-avatar-skin@3` PNGs (from the avatars pack or Avatar Studio), decoded from their bytes.
 * - The package builds every character: its 29-bone `playdrop-humanoid@1` rig, its 25 parts, its skin atlases and
 *   its two render modes, `box` (flat boxes) and `voxel` (the outer layer as real voxels: hair, hats, armour).
 *   The mode is a parameter here as it is in the package; a template takes it from its world style.
 * - The loader then merges the 25 parts of a character into one skinned mesh on one shared atlas and one shared
 *   material (1 draw call per character, 1 shader for all of them), and samples the canonical clips
 *   (`core_idle`, `core_walk`, `core_run`, `core_jump`, `core_sit`, `core_interact`) once per body template.
 *   No second avatar renderer: geometry, rig, clips and textures all come from the package.
 *
 * First written for the walk and drive city (from `playdrop-original-voxel-vice`), moved here unchanged in
 * behaviour for `box`, with `voxel` added.
 */
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  Group,
  Matrix4,
  MeshStandardMaterial,
  NearestFilter,
  NoColorSpace,
  Quaternion,
  RGBAFormat,
  SkinnedMesh,
  SRGBColorSpace,
  UnsignedByteType,
  Vector3,
  type Material,
  type Mesh,
  type Object3D,
  Skeleton,
  type Texture,
} from "three";
import {
  createAvatarFromSkinImage,
  decodeAvatarSkinPng,
  getAvatarTemplate,
  PLAYDROP_AVATAR_PART_NAMES,
  type AvatarRuntimeInstance,
  type AvatarSkinImageDataV2,
  type PlayDropAvatarTemplateId,
} from "@playdrop/avatar";

import { actorFactory, AvatarPlayback, captureBindPose, disposeOfficialAvatar, MergedAvatarActor, PoseBuffer, type BindPose, type SampledClip } from "./avatar-playback";
export * from "./avatar-playback";

export type AvatarRenderMode = "box" | "voxel";

export const CORE_CLIPS = [
  "core_idle",
  "core_walk",
  "core_run",
  "core_jump",
  "core_sit",
  "core_interact",
] as const;

export type CoreClipId = (typeof CORE_CLIPS)[number];

export const BONE = {
  Hips: "mixamorig:Hips",
  Spine: "mixamorig:Spine",
  Spine1: "mixamorig:Spine1",
  Spine2: "mixamorig:Spine2",
  Neck: "mixamorig:Neck",
  Head: "mixamorig:Head",
  LeftShoulder: "mixamorig:LeftShoulder",
  LeftArm: "mixamorig:LeftArm",
  LeftForeArm: "mixamorig:LeftForeArm",
  LeftHand: "mixamorig:LeftHand",
  RightShoulder: "mixamorig:RightShoulder",
  RightArm: "mixamorig:RightArm",
  RightForeArm: "mixamorig:RightForeArm",
  RightHand: "mixamorig:RightHand",
  LeftUpLeg: "mixamorig:LeftUpLeg",
  LeftLeg: "mixamorig:LeftLeg",
  LeftFoot: "mixamorig:LeftFoot",
  RightUpLeg: "mixamorig:RightUpLeg",
  RightLeg: "mixamorig:RightLeg",
  RightFoot: "mixamorig:RightFoot",
} as const;

export type BoneKey = keyof typeof BONE;

export interface OfficialAvatar {
  instance: AvatarRuntimeInstance;
  template: PlayDropAvatarTemplateId;
  object: Object3D;
  rigRoot: Object3D;
  bones: Bone[];
  parts: Record<string, Object3D>;
  disposed: boolean;
}

export function createOfficialAvatar(skin: AvatarSkinImageDataV2, renderMode: AvatarRenderMode = "box"): OfficialAvatar {
  const instance = createAvatarFromSkinImage(skin, {
    renderMode,
    joints: "on",
    showSkeleton: false,
  });
  const object = instance.object;
  const sel = instance.capabilities?.selection;
  if (!sel) throw new Error("avatar_selection_missing");
  const rigRoot = object.getObjectByName("BlockyRig");
  if (!rigRoot) throw new Error("avatar_rig_root_missing");

  for (const child of [...object.children]) {
    if (child !== rigRoot) object.remove(child);
  }
  const toDetach: Object3D[] = [];
  object.traverse((o) => {
    if (o.userData?.playdropDemoAttachment) toDetach.push(o);
  });
  for (const d of toDetach) d.removeFromParent();

  const bones: Bone[] = [];
  rigRoot.traverse((o) => {
    if ((o as Bone).isBone) bones.push(o as Bone);
  });
  object.updateMatrixWorld(true);
  return {
    instance,
    template: skin.template,
    object,
    rigRoot,
    bones,
    parts: sel.parts,
    disposed: false,
  };
}

/** Decode from PNG bytes. Never read skins back through a canvas: Brave and anti-fingerprinting extensions add getImageData noise. */
export async function loadSkinImage(url: string): Promise<AvatarSkinImageDataV2> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`avatar_skin_fetch_failed:${url}:${response.status}`);
  return decodeAvatarSkinPng(await response.arrayBuffer());
}

interface HelperDef {
  index: number;
  start: number;
  end: number;
  parent: number;
  restWorld: Matrix4;
  restPivot: Vector3;
  startRestInv: Matrix4;
  endRestInv: Matrix4;
}

export class RigModel {
  readonly names: string[];
  readonly index = new Map<string, number>();
  readonly parent: Int16Array;
  readonly restPos: Float32Array;
  readonly restQuat: Float32Array;
  readonly rigMatrix = new Matrix4();
  readonly rigQuat = new Quaternion();
  readonly restWorld: Matrix4[] = [];
  readonly helpers: HelperDef[] = [];
  readonly b: Record<BoneKey, number>;

  constructor(readonly template: PlayDropAvatarTemplateId, a: OfficialAvatar) {
    a.object.updateMatrixWorld(true);
    const bones = a.bones;
    if (bones.length !== 29) throw new Error(`avatar_bone_count:${bones.length}`);
    this.names = bones.map((b) => b.name);
    bones.forEach((b, i) => this.index.set(b.name, i));
    const n = bones.length;
    this.parent = new Int16Array(n);
    this.restPos = new Float32Array(n * 3);
    this.restQuat = new Float32Array(n * 4);
    a.rigRoot.updateMatrix();
    this.rigMatrix.copy(a.rigRoot.matrix);
    this.rigQuat.copy(a.rigRoot.quaternion);
    const invAvatar = new Matrix4().copy(a.object.matrixWorld).invert();

    bones.forEach((b, i) => {
      this.parent[i] = b.parent && (b.parent as Bone).isBone ? this.index.get(b.parent.name)! : -1;
      b.position.toArray(this.restPos, i * 3);
      b.quaternion.toArray(this.restQuat, i * 4);
      this.restWorld.push(new Matrix4().multiplyMatrices(invAvatar, b.matrixWorld));
    });

    const t = getAvatarTemplate(template) as unknown as {
      data: { shared: { bones: { name: string; helper?: { start: string; end: string } }[] } };
    };
    for (const r of t.data.shared.bones) {
      if (!r.helper) continue;
      const i = this.index.get(r.name)!;
      const s = this.index.get(r.helper.start)!;
      const e = this.index.get(r.helper.end)!;
      this.helpers.push({
        index: i,
        start: s,
        end: e,
        parent: this.parent[i],
        restWorld: this.restWorld[i].clone(),
        restPivot: new Vector3().setFromMatrixPosition(this.restWorld[i]),
        startRestInv: this.restWorld[s].clone().invert(),
        endRestInv: this.restWorld[e].clone().invert(),
      });
    }

    this.b = Object.fromEntries(
      Object.entries(BONE).map(([k, name]) => {
        const idx = this.index.get(name);
        if (idx === undefined) throw new Error(`avatar_bone_missing:${name}`);
        return [k, idx];
      }),
    ) as Record<BoneKey, number>;
  }

  get count(): number {
    return this.names.length;
  }
}

export class ClipBank {
  readonly clips = new Map<CoreClipId, SampledClip>();
  private readonly fkBuf: PoseBuffer;

  /**
   * Clips are sampled when first asked for: a loading screen pays for the idle pose only (a few ms), and each
   * other clip costs its few ms once, the first time a character walks, runs, jumps, sits or interacts. The
   * sampler avatar stays alive for that; the avatar system disposes it.
   */
  constructor(readonly rig: RigModel, private readonly sampler: AvatarRuntimeInstance, private readonly bones: readonly Bone[]) {
    if (!sampler.capabilities?.timeline) throw new Error("avatar_timeline_missing");
    this.fkBuf = new PoseBuffer(rig);
    for (const id of CORE_CLIPS) {
      if (!sampler.capabilities.timeline.animations.some((a) => a.id === id)) throw new Error(`avatar_clip_missing:${id}`);
    }
    this.get("core_idle");
  }

  private sample(id: CoreClipId): SampledClip {
    const timeline = this.sampler.capabilities!.timeline!;
    const def = timeline.animations.find((a) => a.id === id)!;
    const n = this.rig.count, bones = this.bones;
    const frames = Math.max(2, Math.round(def.duration * 30) + (def.loop ? 0 : 1));
    const step = def.loop ? def.duration / frames : def.duration / (frames - 1);
    const pos = new Float32Array(frames * n * 3);
    const quat = new Float32Array(frames * n * 4);
    timeline.play(id);
    timeline.pause();
    for (let f = 0; f < frames; f++) {
      timeline.seek(Math.min(def.duration, f * step));
      for (let i = 0; i < n; i++) {
        bones[i].position.toArray(pos, (f * n + i) * 3);
        bones[i].quaternion.toArray(quat, (f * n + i) * 4);
      }
    }
    const clip: SampledClip = {
      id,
      duration: def.duration,
      loop: Boolean(def.loop),
      frames,
      step,
      pos,
      quat,
      groundSpeed: id === "core_run" ? 4.8 : id === "core_walk" ? 1.75 : 1,
    };
    if (def.loop && (id === "core_walk" || id === "core_run")) {
      measureGait(clip, this.fkBuf);
    }
    this.sampler.reset?.();
    return clip;
  }

  get(id: CoreClipId): SampledClip {
    let clip = this.clips.get(id);
    if (!clip) {
      clip = this.sample(id);
      this.clips.set(id, clip);
    }
    return clip;
  }
}

function measureGait(clip: SampledClip, buf: PoseBuffer): void {
  const rig = buf.rig;
  const n = rig.count;
  const foot = rig.b.LeftFoot;
  const z: number[] = [];
  const y: number[] = [];
  const v = new Vector3();
  for (let f = 0; f < clip.frames; f++) {
    buf.pos.set(clip.pos.subarray(f * n * 3, (f + 1) * n * 3));
    buf.quat.set(clip.quat.subarray(f * n * 4, (f + 1) * n * 4));
    buf.fk();
    buf.bonePos(foot, v);
    z.push(v.z);
    y.push(v.y);
  }
  const sortedY = [...y].sort((a, b) => a - b);
  const plantedY = sortedY[Math.floor(sortedY.length * 0.45)];
  let travel = 0;
  let time = 0;
  for (let f = 0; f < clip.frames; f++) {
    const g = (f + 1) % clip.frames;
    if (y[f] <= plantedY && y[g] <= plantedY) {
      const dz = z[f] - z[g];
      if (dz > 0) {
        travel += dz;
        time += clip.step;
      }
    }
  }
  if (time > 0 && travel / time > 0.2) {
    clip.groundSpeed = travel / time;
  }
}

export function mergeableSkin(skin: AvatarSkinImageDataV2): boolean {
  return skin.materials.every(
    (m) => m.opacity === 1 && m.transmission === 0 && m.emissive === 0 && m.clearcoat === 0 && m.sheen === 0,
  );
}

interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class AvatarAtlas {
  readonly width: number;
  height = 0;
  private color: Uint8Array;
  private orm: Uint8Array;
  private shelfX = 0;
  private shelfY = 0;
  private shelfH = 0;
  colorTexture: DataTexture | null = null;
  ormTexture: DataTexture | null = null;

  constructor(width = 512, private capacity = 512) {
    this.width = width;
    this.color = new Uint8Array(width * capacity * 4);
    this.orm = new Uint8Array(width * capacity * 4);
  }

  private grow(rows: number): void {
    if (rows <= this.capacity) return;
    let cap = this.capacity;
    while (cap < rows) cap *= 2;
    const c = new Uint8Array(this.width * cap * 4);
    const o = new Uint8Array(this.width * cap * 4);
    c.set(this.color);
    o.set(this.orm);
    this.color = c;
    this.orm = o;
    this.capacity = cap;
  }

  private alloc(w: number, h: number): Region {
    const W = w + 2;
    const H = h + 2;
    if (this.shelfX + W > this.width) {
      this.shelfY += this.shelfH;
      this.shelfX = 0;
      this.shelfH = 0;
    }
    const r = { x: this.shelfX + 1, y: this.shelfY + 1, w, h };
    this.shelfX += W;
    this.shelfH = Math.max(this.shelfH, H);
    this.height = Math.max(this.height, this.shelfY + this.shelfH);
    this.grow(this.height);
    return r;
  }

  add(map: Texture, roughnessMap: Texture, metalnessMap: Texture): Region {
    const img = map.image as { width: number; height: number; data: Uint8Array };
    const rough = (roughnessMap.image as { data: Uint8Array }).data;
    const metal = (metalnessMap.image as { data: Uint8Array }).data;
    const { width: w, height: h, data } = img;
    const r = this.alloc(w, h);
    for (let y = -1; y <= h; y++) {
      for (let x = -1; x <= w; x++) {
        const sx = Math.min(w - 1, Math.max(0, x));
        const sy = Math.min(h - 1, Math.max(0, y));
        const s = (sx + sy * w) * 4;
        const d = (r.x + x + (r.y + y) * this.width) * 4;
        this.color[d] = data[s];
        this.color[d + 1] = data[s + 1];
        this.color[d + 2] = data[s + 2];
        this.color[d + 3] = data[s + 3];
        this.orm[d] = 255;
        this.orm[d + 1] = rough[s];
        this.orm[d + 2] = metal[s];
        this.orm[d + 3] = 255;
      }
    }
    return r;
  }

  private readonly solids = new Map<string, Region>();

  /** A flat colour patch for voxels that carry a material instead of atlas texels (the `voxel` render mode). */
  addSolid(red: number, green: number, blue: number, roughness: number, metalness: number): Region {
    const key = `${red},${green},${blue},${roughness},${metalness}`;
    const known = this.solids.get(key);
    if (known) return known;
    const r = this.alloc(2, 2);
    for (let y = -1; y <= 2; y++) {
      for (let x = -1; x <= 2; x++) {
        const d = (r.x + x + (r.y + y) * this.width) * 4;
        this.color[d] = red;
        this.color[d + 1] = green;
        this.color[d + 2] = blue;
        this.color[d + 3] = 255;
        this.orm[d] = 255;
        this.orm[d + 1] = roughness;
        this.orm[d + 2] = metalness;
        this.orm[d + 3] = 255;
      }
    }
    this.solids.set(key, r);
    return r;
  }

  build(): { color: DataTexture; orm: DataTexture } {
    const rows = Math.max(1, this.height);
    const mk = (src: Uint8Array, name: string, cs: typeof SRGBColorSpace | typeof NoColorSpace) => {
      const t = new DataTexture(src.slice(0, this.width * rows * 4), this.width, rows, RGBAFormat, UnsignedByteType);
      t.name = name;
      t.colorSpace = cs;
      t.magFilter = t.minFilter = NearestFilter;
      t.wrapS = t.wrapT = ClampToEdgeWrapping;
      t.generateMipmaps = false;
      t.flipY = false;
      t.needsUpdate = true;
      return t;
    };
    this.colorTexture = mk(this.color, "city-avatar-atlas-color", SRGBColorSpace);
    this.ormTexture = mk(this.orm, "city-avatar-atlas-orm", NoColorSpace);
    return { color: this.colorTexture, orm: this.ormTexture };
  }

  uv(r: Region, u: number, v: number, out: [number, number]): [number, number] {
    out[0] = (r.x + u * r.w) / this.width;
    out[1] = (r.y + v * r.h) / this.height;
    return out;
  }

  dispose(): void {
    this.colorTexture?.dispose();
    this.ormTexture?.dispose();
  }
}

export interface PendingMerge {
  /** Per part: the atlas region of each of its materials (index 0 is the part's own atlas). */
  regions: Region[][];
  parts: Mesh[];
}

const _solid = new Color();

export function collectParts(parts: Record<string, unknown>, atlas: AvatarAtlas): PendingMerge {
  const meshes: Mesh[] = [];
  const regions: Region[][] = [];
  for (const name of PLAYDROP_AVATAR_PART_NAMES) {
    const mesh = parts[name] as Mesh;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const m = list[0] as Material & {
      map: Texture;
      roughnessMap: Texture;
      metalnessMap: Texture;
    };
    if (!m?.map || !m.roughnessMap || !m.metalnessMap) {
      throw new Error(`avatar_part_atlas_missing:${name}`);
    }
    const own: Region[] = [atlas.add(m.map, m.roughnessMap, m.metalnessMap)];
    // `voxel` mode: outer-layer voxels are drawn with the skin's material records, one group per material.
    for (const group of mesh.geometry.groups) {
      const index = group.materialIndex ?? 0;
      if (index === 0 || own[index]) continue;
      const solid = list[index] as Material & { color: Color; roughness?: number; metalness?: number };
      _solid.copy(solid.color).convertLinearToSRGB();
      own[index] = atlas.addSolid(Math.round(_solid.r * 255), Math.round(_solid.g * 255), Math.round(_solid.b * 255),
        Math.round((solid.roughness ?? 1) * 255), Math.round((solid.metalness ?? 0) * 255));
    }
    regions.push(own);
    meshes.push(mesh);
  }
  return { regions, parts: meshes };
}

export function mergeGeometry(p: PendingMerge, atlas: AvatarAtlas): BufferGeometry {
  let count = 0;
  for (const m of p.parts) count += m.geometry.getAttribute("position").count;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const si = new Uint16Array(count * 4);
  const sw = new Float32Array(count * 4);
  let o = 0;
  const t: [number, number] = [0, 0];
  p.parts.forEach((mesh, k) => {
    const g = mesh.geometry;
    if (g.index) throw new Error("avatar_part_geometry_indexed");
    const P = g.getAttribute("position");
    const N = g.getAttribute("normal");
    const U = g.getAttribute("uv");
    const I = g.getAttribute("skinIndex");
    const Wt = g.getAttribute("skinWeight");
    const own = p.regions[k];
    // Material index of each vertex (groups cover the non-indexed geometry in order).
    const groups = g.groups;
    let groupAt = 0;
    for (let i = 0; i < P.count; i++, o++) {
      while (groupAt < groups.length - 1 && i >= groups[groupAt].start + groups[groupAt].count) groupAt++;
      const materialIndex = groups.length ? groups[groupAt].materialIndex ?? 0 : 0;
      const r = own[materialIndex] ?? own[0];
      pos[o * 3] = P.getX(i);
      pos[o * 3 + 1] = P.getY(i);
      pos[o * 3 + 2] = P.getZ(i);
      nor[o * 3] = N.getX(i);
      nor[o * 3 + 1] = N.getY(i);
      nor[o * 3 + 2] = N.getZ(i);
      if (materialIndex === 0) atlas.uv(r, U.getX(i), U.getY(i), t);
      else atlas.uv(r, 0.5, 0.5, t);
      uv[o * 2] = t[0];
      uv[o * 2 + 1] = t[1];
      for (let c = 0; c < 4; c++) {
        si[o * 4 + c] = I.getComponent(i, c);
        sw[o * 4 + c] = Wt.getComponent(i, c);
      }
    }
  });
  const geo = new BufferGeometry();
  geo.name = "city-avatar-merged";
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setAttribute("normal", new BufferAttribute(nor, 3));
  geo.setAttribute("uv", new BufferAttribute(uv, 2));
  geo.setAttribute("skinIndex", new BufferAttribute(si, 4));
  geo.setAttribute("skinWeight", new BufferAttribute(sw, 4));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export interface TemplateKit {
  rig: RigModel;
  bind: BindPose;
  makeActor: ReturnType<typeof actorFactory>;
  bank: ClipBank;
  scratch: PoseBuffer;
}

export class AvatarSystem extends AvatarPlayback {
  readonly atlas = new AvatarAtlas();
  readonly renderMode: AvatarRenderMode;
  readonly kits = new Map<PlayDropAvatarTemplateId, TemplateKit>();
  readonly geometries = new Map<string, BufferGeometry>();
  readonly skins = new Map<string, AvatarSkinImageDataV2>();
  readonly material: MeshStandardMaterial;
  private readonly samplers: OfficialAvatar[] = [];

  private constructor(
    images: ReadonlyArray<{ id: string; image: AvatarSkinImageDataV2 }>,
    options: { renderMode?: AvatarRenderMode } = {},
  ) {
    super();
    this.renderMode = options.renderMode ?? "box";
    const pending: Array<{ id: string; image: AvatarSkinImageDataV2; merge: PendingMerge; seed: OfficialAvatar }> = [];

    for (const { id, image } of images) {
      this.skins.set(id, image);
      const seed = createOfficialAvatar(image, this.renderMode);
      if (!this.kits.has(image.template)) {
        const sampler = seed;
        const bind = captureBindPose(seed);
        const makeActor = actorFactory(bind);
        const rig = new RigModel(image.template, sampler);
        const bank = new ClipBank(rig, sampler.instance, sampler.bones);
        this.kits.set(image.template, { rig, bank, bind, makeActor, scratch: new PoseBuffer(rig) });
        this.samplers.push(sampler); // kept alive: clips are sampled on first use
      }
      const merge = collectParts(seed.parts, this.atlas);
      pending.push({ id, image, merge, seed });
    }

    const { color, orm } = this.atlas.build();
    this.material = new MeshStandardMaterial({
      map: color,
      roughnessMap: orm,
      metalnessMap: orm,
      roughness: 1,
      metalness: 1,
    });

    for (const p of pending) {
      const geo = mergeGeometry(p.merge, this.atlas);
      this.geometries.set(p.id, geo);
      if (!this.samplers.includes(p.seed)) disposeOfficialAvatar(p.seed);
    }
  }

  static async loadFromUrls(urls: Record<string, string>, options: { renderMode?: AvatarRenderMode } = {}): Promise<AvatarSystem> {
    const entries = await Promise.all(
      Object.entries(urls).map(async ([id, url]) => ({
        id,
        image: await loadSkinImage(url),
      })),
    );
    return new AvatarSystem(entries, options);
  }

  static fromDecodedSkins(
    images: ReadonlyArray<{ id: string; image: AvatarSkinImageDataV2 }>,
    options: { renderMode?: AvatarRenderMode } = {},
  ): AvatarSystem {
    return new AvatarSystem(images, options);
  }

  createActor(skinId: string): MergedAvatarActor {
    const skin = this.skins.get(skinId) ?? this.skins.values().next().value!;
    const geo = this.geometries.get(skinId) ?? this.geometries.values().next().value!;
    const official = this.kits.get(skin.template)!.makeActor();
    return new MergedAvatarActor(official, skinId, geo, this.material);
  }

  private disposed = false;

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const sampler of this.samplers) disposeOfficialAvatar(sampler);
    this.samplers.length = 0;
    for (const g of this.geometries.values()) g.dispose();
    this.material.dispose();
    this.atlas.dispose();
  }
}
