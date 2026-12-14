/** Render the package rig from its merged skin and sampled animation. This player has no dependency on the skin editor or source animation library. */
import { Bone, Group, Matrix4, Quaternion, Skeleton, SkinnedMesh, Vector3, type BufferGeometry, type Material, type MeshStandardMaterial, type Object3D } from "three";
import type { PlayDropAvatarTemplateId } from "@playdrop/avatar";
import type { ClipBank, CoreClipId, OfficialAvatar, RigModel } from "./avatar";

export function disposeOfficialAvatar(a: OfficialAvatar): void {
  if (a.disposed) return;
  a.disposed = true;
  a.object.removeFromParent();
  a.instance.dispose();
}

const _m = new Matrix4();
const _q = new Quaternion();
const _s = new Vector3(1, 1, 1);
const _v = new Vector3();
const _a = new Vector3();
const _b = new Vector3();
const _sq = new Quaternion();
const _eq = new Quaternion();
const _sp = new Vector3();
const _ep = new Vector3();
const _sd = new Matrix4();
const _ed = new Matrix4();
const _md = new Matrix4();
const _inv = new Matrix4();

export type PoseRig = Pick<RigModel, "count" | "b" | "parent" | "restPos" | "restQuat" | "helpers" | "rigMatrix">;

export class PoseBuffer {
  readonly pos: Float32Array;
  readonly quat: Float32Array;
  readonly world: Matrix4[];

  constructor(readonly rig: PoseRig) {
    const n = rig.count;
    this.pos = new Float32Array(n * 3);
    this.quat = new Float32Array(n * 4);
    this.world = Array.from({ length: n }, () => new Matrix4());
    this.rest();
  }

  rest(): this {
    this.pos.set(this.rig.restPos);
    this.quat.set(this.rig.restQuat);
    return this;
  }

  fk(): this {
    const rig = this.rig;
    const n = rig.count;
    for (let i = 0; i < n; i++) {
      _v.fromArray(this.pos, i * 3);
      _q.fromArray(this.quat, i * 4);
      _m.compose(_v, _q, _s);
      const p = rig.parent[i];
      if (p < 0) {
        this.world[i].multiplyMatrices(rig.rigMatrix, _m);
      } else {
        this.world[i].multiplyMatrices(this.world[p], _m);
      }
    }
    return this;
  }

  bonePos(i: number, out: Vector3): Vector3 {
    return out.setFromMatrixPosition(this.world[i]);
  }

  solveHelpers(): void {
    for (const h of this.rig.helpers) {
      _sd.multiplyMatrices(this.world[h.start], h.startRestInv);
      _ed.multiplyMatrices(this.world[h.end], h.endRestInv);
      _sd.decompose(_sp, _sq, _a);
      _ed.decompose(_ep, _eq, _b);
      _sq.slerp(_eq, 0.5);
      _a.copy(h.restPivot).applyMatrix4(_sd);
      _b.copy(h.restPivot).applyMatrix4(_ed);
      _a.lerp(_b, 0.5);
      _b.copy(h.restPivot).applyQuaternion(_sq);
      _a.sub(_b);
      _md.compose(_a, _sq, _s);
      _md.multiply(h.restWorld);
      this.world[h.index].copy(_md);
      _inv.copy(this.world[h.parent]).invert().multiply(_md);
      _inv.decompose(_v, _q, _a);
      _v.toArray(this.pos, h.index * 3);
      _q.toArray(this.quat, h.index * 4);
    }
  }

  write(bones: readonly Bone[]): void {
    for (let i = 0; i < bones.length; i++) {
      bones[i].position.fromArray(this.pos, i * 3);
      bones[i].quaternion.fromArray(this.quat, i * 4);
    }
  }
}

export interface SampledClip {
  id: CoreClipId;
  duration: number;
  loop: boolean;
  frames: number;
  step: number;
  pos: Float32Array;
  quat: Float32Array;
  groundSpeed: number;
}

const _qa = new Quaternion();
const _qb = new Quaternion();

export function sampleClip(clip: SampledClip, t: number, out: PoseBuffer, w = 1): void {
  const n = out.rig.count;
  let u = t / clip.step;
  let f0: number;
  let f1: number;
  if (clip.loop) {
    u = ((u % clip.frames) + clip.frames) % clip.frames;
    f0 = Math.floor(u);
    f1 = (f0 + 1) % clip.frames;
  } else {
    u = Math.max(0, Math.min(clip.frames - 1, u));
    f0 = Math.floor(u);
    f1 = Math.min(clip.frames - 1, f0 + 1);
  }
  const k = u - f0;
  const P = clip.pos;
  const Q = clip.quat;
  const op = out.pos;
  const oq = out.quat;
  for (let i = 0; i < n; i++) {
    const a3 = (f0 * n + i) * 3;
    const b3 = (f1 * n + i) * 3;
    const o3 = i * 3;
    for (let c = 0; c < 3; c++) {
      const s = P[a3 + c] + (P[b3 + c] - P[a3 + c]) * k;
      op[o3 + c] = w >= 1 ? s : op[o3 + c] + (s - op[o3 + c]) * w;
    }
    const a4 = (f0 * n + i) * 4;
    const b4 = (f1 * n + i) * 4;
    const o4 = i * 4;
    _qa.set(Q[a4], Q[a4 + 1], Q[a4 + 2], Q[a4 + 3]);
    _qb.set(Q[b4], Q[b4 + 1], Q[b4 + 2], Q[b4 + 3]);
    _qa.slerp(_qb, k);
    if (w < 1) {
      _qb.set(oq[o4], oq[o4 + 1], oq[o4 + 2], oq[o4 + 3]);
      _qb.slerp(_qa, w);
      _qa.copy(_qb);
    }
    oq[o4] = _qa.x;
    oq[o4 + 1] = _qa.y;
    oq[o4 + 2] = _qa.z;
    oq[o4 + 3] = _qa.w;
  }
}

type ActorBones = Pick<OfficialAvatar, "object" | "rigRoot" | "bones" | "template">;

/** Copy the package's bind pose once. Actors share geometry and inverse bind matrices, but each has
 * independent bones and a skeleton texture. The merged skin no longer needs the original 25 part meshes. */
export interface BindPose {
  template: PlayDropAvatarTemplateId;
  nodes: { name: string; parent: number; bone: boolean; matrix: number[] }[];
  rigRoot: number;
  poseOrder: number[];
  skinOrder: number[];
  inverses: number[][];
}

export function captureBindPose(source: OfficialAvatar): BindPose {
  const skeleton = (source.parts.Chest as SkinnedMesh).skeleton;
  const keep = new Set<Object3D>();
  for (const bone of source.bones) {
    for (let node: Object3D | null = bone; node && !keep.has(node); node = node.parent) keep.add(node);
  }
  const nodes: Object3D[] = [];
  source.object.traverse(node => { if (keep.has(node)) nodes.push(node); });
  return {
    template: source.template, rigRoot: nodes.indexOf(source.rigRoot),
    nodes: nodes.map(node => ({ name: node.name, parent: nodes.indexOf(node.parent!), bone: Boolean((node as Bone).isBone), matrix: node.matrix.toArray() })),
    poseOrder: source.bones.map(b => nodes.indexOf(b)), skinOrder: skeleton.bones.map(b => nodes.indexOf(b)),
    inverses: skeleton.boneInverses.map(m => m.toArray()),
  };
}

export function actorFactory(bind: BindPose) {
  const prototypes = bind.nodes.map(node => {
    const object = node.bone ? new Bone() : new Group();
    object.name = node.name;
    new Matrix4().fromArray(node.matrix).decompose(object.position, object.quaternion, object.scale);
    return object;
  });
  const inverses = bind.inverses.map(m => new Matrix4().fromArray(m));
  return () => {
    const copy = prototypes.map(node => node.clone(false));
    for (let i = 1; i < copy.length; i++) copy[bind.nodes[i].parent].add(copy[i]);
    return {
      object: copy[0], rigRoot: copy[bind.rigRoot], template: bind.template,
      bones: bind.poseOrder.map(i => copy[i] as Bone),
      skeleton: new Skeleton(bind.skinOrder.map(i => copy[i] as Bone), inverses),
    };
  };
}

export class MergedAvatarActor {
  readonly root = new Group();
  readonly mesh: SkinnedMesh;
  skinId: string;
  readonly official: ActorBones;
  private readonly release: () => void;

  constructor(
    official: OfficialAvatar | (ActorBones & { skeleton: Skeleton }),
    skinId: string,
    geometry: BufferGeometry,
    material: Material,
  ) {
    this.official = official;
    this.skinId = skinId;
    this.root.name = `city-avatar-${official.template}`;
    this.root.add(official.object);
    const skeleton = "skeleton" in official ? official.skeleton : (official.parts.Chest as SkinnedMesh).skeleton;
    if ("parts" in official) {
      for (const part of Object.values(official.parts)) part.removeFromParent();
      this.release = () => disposeOfficialAvatar(official);
    } else {
      this.release = () => skeleton.dispose();
    }
    const mesh = new SkinnedMesh(geometry, material);
    mesh.name = "city-avatar-merged";
    mesh.frustumCulled = false;
    official.rigRoot.add(mesh);
    mesh.bind(skeleton, new Matrix4());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.mesh = mesh;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.release();
  }
}

const _leanQ = new Quaternion();
const _spineQ = new Quaternion();
const _zAxis = new Vector3(0, 0, 1);

interface PoseKit {
  rig: PoseRig;
  bank: Pick<ClipBank, "get">;
  scratch: PoseBuffer;
}

/** Both prebuilt and live avatars pose the same package bones with the same sampled clips. */
export abstract class AvatarPlayback {
  abstract readonly kits: ReadonlyMap<PlayDropAvatarTemplateId, PoseKit>;
  abstract readonly material: MeshStandardMaterial;
  abstract createActor(skinId: string): MergedAvatarActor;
  abstract dispose(): void;

  poseActor(
    actor: MergedAvatarActor,
    mode: "idle" | "walk" | "run" | "sprint" | "jump" | "sit" | "interact",
    animTime: number,
    speed: number,
    lean = 0,
  ): void {
    const kit = this.kits.get(actor.official.template);
    if (!kit) return;
    const { rig, bank, scratch } = kit;

    if (mode === "jump") {
      sampleClip(bank.get("core_jump"), Math.min(animTime, 0.55), scratch, 1);
    } else if (mode === "sit") {
      sampleClip(bank.get("core_sit"), animTime, scratch, 1);
    } else if (mode === "interact") {
      sampleClip(bank.get("core_interact"), animTime, scratch, 1);
    } else if (speed < 0.25 || mode === "idle") {
      sampleClip(bank.get("core_idle"), animTime, scratch, 1);
    } else if (speed < 4.8 && mode === "walk") {
      const walk = bank.get("core_walk");
      const rate = Math.max(0.65, speed / Math.max(0.5, walk.groundSpeed));
      sampleClip(walk, animTime * rate, scratch, 1);
    } else {
      sampleClip(bank.get("core_idle"), animTime, scratch, 1);
      const run = bank.get("core_run");
      const rate = Math.max(0.75, speed / Math.max(0.8, run.groundSpeed));
      sampleClip(run, animTime * rate, scratch, 0.78);
    }

    if (Math.abs(lean) > 1e-3) {
      const spineIdx = rig.b.Spine1;
      _spineQ.fromArray(scratch.quat, spineIdx * 4);
      _leanQ.setFromAxisAngle(_zAxis, lean);
      _spineQ.multiply(_leanQ).toArray(scratch.quat, spineIdx * 4);
    }

    scratch.fk();
    scratch.solveHelpers();
    scratch.write(actor.official.bones);
  }

}

