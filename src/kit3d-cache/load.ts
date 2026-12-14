import { gunzipSync } from "fflate";
import { CachedAvatars } from "../kit3d/avatar-cache";

/** Load the local, build-time bake on WebGL 2 browsers as well as native-stream browsers. */
export async function loadCachedAvatars(url: string): Promise<CachedAvatars> {
  if (typeof DecompressionStream === "function") return CachedAvatars.load(url);
  const response = await fetch(url);
  if (!response.ok) throw Error(`Avatar cache unavailable (${response.status})`);
  const compressed = new Uint8Array(await response.arrayBuffer());
  return new CachedAvatars(gunzipSync(compressed).buffer);
}
