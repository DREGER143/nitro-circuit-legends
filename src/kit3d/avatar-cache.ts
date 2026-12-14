/** Build-time cache of the official package's atlas, skinned vertices, bind poses and sampled clips.
 * The payload starts with a JSON directory followed by aligned typed arrays. A single gzip stream keeps
 * the offline asset small; the renderer reads views of the decoded buffer without copying the attributes. */
import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, Matrix4, MeshStandardMaterial, NearestFilter, NoColorSpace, RGBAFormat, SRGBColorSpace, Vector3 } from "three";
import type { PlayDropAvatarTemplateId } from "@playdrop/avatar";
import { actorFactory, AvatarPlayback, MergedAvatarActor, PoseBuffer, type BindPose, type PoseRig, type SampledClip } from "./avatar-playback";
import type { CoreClipId } from "./avatar";

export type Span = [offset: number, length: number];
type StoredClip = Omit<SampledClip, "pos" | "quat"> & { pos: Span; quat: Span };
type StoredHelper = { index: number; parent: number; start: number; end: number; restWorld: number[]; restPivot: number[]; startRestInv: number[]; endRestInv: number[] };
export interface AvatarCache {
  atlas: { width: number; height: number; color: Span; orm: Span };
  skins: { id: string; template: PlayDropAvatarTemplateId; position: Span; normal: Span; uv: Span; skinIndex: Span; skinWeight: Span }[];
  bodies: { bind: BindPose; parent: number[]; restPos: Span; restQuat: Span; b: PoseRig["b"]; rigMatrix: number[]; helpers: StoredHelper[]; clips: StoredClip[] }[];
}

export class CachedAvatars extends AvatarPlayback {
  readonly kits = new Map<PlayDropAvatarTemplateId, { rig: PoseRig; bank: { get(id: CoreClipId): SampledClip }; scratch: PoseBuffer; makeActor: ReturnType<typeof actorFactory> }>();
  private readonly skins = new Map<string, { template: PlayDropAvatarTemplateId; geometry: BufferGeometry }>();
  readonly material: MeshStandardMaterial;
  private readonly color: DataTexture;
  private readonly orm: DataTexture;

  static async load(url: string): Promise<CachedAvatars> {
    const response = await fetch(url);
    if (!response.ok || !response.body) throw Error(`Avatar cache unavailable (${response.status})`);
    const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
    return new CachedAvatars(await new Response(stream).arrayBuffer());
  }

  constructor(bytes: ArrayBuffer) {
    super();
    const length = new DataView(bytes).getUint32(0, true);
    const meta: AvatarCache = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length)));
    const start = (4 + length + 3) & ~3;
    const floats = ([offset, count]: Span) => new Float32Array(bytes, start + offset, count);
    const atlas = (span: Span, srgb: boolean) => {
      const data = new Uint8Array(bytes, start + span[0], span[1]);
      const t = new DataTexture(data, meta.atlas.width, meta.atlas.height, RGBAFormat);
      t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
      t.magFilter = t.minFilter = NearestFilter;
      t.wrapS = t.wrapT = ClampToEdgeWrapping;
      t.generateMipmaps = t.flipY = false;
      t.needsUpdate = true;
      return t;
    };
    this.color = atlas(meta.atlas.color, true);
    this.orm = atlas(meta.atlas.orm, false);
    this.material = new MeshStandardMaterial({ map: this.color, roughnessMap: this.orm, metalnessMap: this.orm, roughness: 1, metalness: 1 });
    for (const body of meta.bodies) {
      const matrix = (arr: number[]) => new Matrix4().fromArray(arr);
      const rig: PoseRig = { count: body.parent.length, parent: Int16Array.from(body.parent), b: body.b,
        restPos: floats(body.restPos), restQuat: floats(body.restQuat), rigMatrix: matrix(body.rigMatrix),
        helpers: body.helpers.map(h => ({ ...h, restWorld: matrix(h.restWorld), restPivot: new Vector3().fromArray(h.restPivot), startRestInv: matrix(h.startRestInv), endRestInv: matrix(h.endRestInv) })) };
      const clips = new Map(body.clips.map(clip => {
        const tracks = (span: Span, scale: number) => {
          const delta = new Int32Array(bytes, start + span[0], span[1]);
          const width = delta.length / clip.frames;
          const values = new Float32Array(delta.length);
          for (let channel = 0; channel < width; channel++) {
            let v = 0;
            for (let f = 0; f < clip.frames; f++) {
              v += delta[channel * clip.frames + f];
              values[f * width + channel] = v / scale;
            }
          }
          return values;
        };
        return [clip.id, { ...clip, pos: tracks(clip.pos, 256), quat: tracks(clip.quat, 8192) }];
      }));
      this.kits.set(body.bind.template, { rig, bank: { get: id => clips.get(id)! }, scratch: new PoseBuffer(rig), makeActor: actorFactory(body.bind) });
    }
    for (const skin of meta.skins) {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(floats(skin.position), 3));
      geometry.setAttribute("normal", new BufferAttribute(floats(skin.normal), 3));
      geometry.setAttribute("uv", new BufferAttribute(floats(skin.uv), 2));
      geometry.setAttribute("skinWeight", new BufferAttribute(floats(skin.skinWeight), 4));
      geometry.setAttribute("skinIndex", new BufferAttribute(new Uint16Array(bytes, start + skin.skinIndex[0], skin.skinIndex[1]), 4));
      this.skins.set(skin.id, { template: skin.template, geometry });
    }
  }

  createActor(id: string): MergedAvatarActor {
    const skin = this.skins.get(id) ?? this.skins.values().next().value!;
    return new MergedAvatarActor(this.kits.get(skin.template)!.makeActor(), id, skin.geometry, this.material);
  }

  dispose(): void {
    for (const skin of this.skins.values()) skin.geometry.dispose();
    this.material.dispose(); this.color.dispose(); this.orm.dispose();
  }
}
