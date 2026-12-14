/** Port of the city baker. Generation merges city outfits and the pinned official rig offline. */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { decodeAvatarSkinPng } from "@playdrop/avatar";
import { AvatarSystem, CORE_CLIPS } from "../src/kit3d/avatar";
import type { AvatarCache, Span } from "../src/kit3d/avatar-cache";
import { DRIVER_IDS } from "../src/driver-ids";

export async function bake(root: string): Promise<Buffer> {
  const images = await Promise.all(DRIVER_IDS.map(async id => {
    const image = await decodeAvatarSkinPng(await readFile(resolve(root, 'assets/avatar', id + '.png')));
    // Both city player outfits have the same gold jacket, hat and red boots at chase distance.
    if (id === 'player-female') {
      return { id, image: { ...image, materials: image.materials.map((material, index) => [10, 16].includes(index)
        ? { ...material, baseColor: '#8b51e8' } : material) } };
    }
    return { id, image };
  }));
  const actors = AvatarSystem.fromDecodedSkins(images, { renderMode: 'box' });
  try {
    let offset = 0;
    const blocks: Buffer[] = [];
    function put(array: Uint8Array | Uint16Array | Int32Array | Float32Array): Span {
      const span: Span = [offset, array.length];
      const block = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
      const pad = (4 - block.length % 4) % 4;
      blocks.push(block, Buffer.alloc(pad));
      offset += block.length + pad;
      return span;
    }
    // Package bone positions are centimetres. At 1/256 cm and 1/8192 quaternion precision
    // the quantization is below a pixel even in close-up. Delta tracks gzip efficiently.
    function tracks(values: Float32Array, frames: number, scale: number) {
      const width = values.length / frames, delta = new Int32Array(values.length);
      for (let channel = 0; channel < width; channel++) {
        let previous = 0;
        for (let f = 0; f < frames; f++) {
          const v = Math.round(values[f * width + channel] * scale);
          delta[channel * frames + f] = v - previous;
          previous = v;
        }
      }
      return put(delta);
    }
    const texture = actors.atlas.colorTexture!.image;
    const meta: AvatarCache = {
      atlas: { width: texture.width, height: texture.height, color: put(texture.data as Uint8Array), orm: put(actors.atlas.ormTexture!.image.data as Uint8Array) },
      bodies: [], skins: [],
    };
    for (const kit of actors.kits.values()) {
      const { rig, bind } = kit;
      meta.bodies.push({ bind, parent: Array.from(rig.parent), restPos: put(rig.restPos), restQuat: put(rig.restQuat), b: rig.b, rigMatrix: rig.rigMatrix.toArray(),
        helpers: rig.helpers.map(h => ({ ...h, restWorld: h.restWorld.toArray(), restPivot: h.restPivot.toArray(), startRestInv: h.startRestInv.toArray(), endRestInv: h.endRestInv.toArray() })),
        clips: CORE_CLIPS.map(id => { const c = kit.bank.get(id); return { ...c, pos: tracks(c.pos, c.frames, 256), quat: tracks(c.quat, c.frames, 8192) }; }) });
    }
    for (const { id, image } of images) {
      const g = actors.geometries.get(id)!;
      const attr = (key: string) => put(g.getAttribute(key).array as Uint16Array | Float32Array);
      meta.skins.push({ id, template: image.template, position: attr("position"), normal: attr("normal"), uv: attr("uv"), skinIndex: attr("skinIndex"), skinWeight: attr("skinWeight") });
    }
    const header = Buffer.from(JSON.stringify(meta));
    const size = Buffer.alloc(4);
    size.writeUInt32LE(header.length);
    return gzipSync(Buffer.concat([size, header, Buffer.alloc((4 - header.length % 4) % 4), ...blocks]));
  } finally { actors.dispose(); }
}
