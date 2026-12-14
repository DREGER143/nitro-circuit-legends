// Load once per grid, before CarView.prepare. Host refs come from the party roster.
import type { PlaydropSDK } from 'playdrop-sdk-types';
import { loadCachedAvatars } from './kit3d-cache/load';
import type { CachedAvatars } from './kit3d/avatar-cache';
import { AvatarPlayback } from './kit3d/avatar-playback';
import type { AvatarSystem } from './kit3d/avatar';
import { DRIVER_IDS } from './driver-ids';

type Seat = { seat: number; avatar?: string | null };
type Host = Pick<PlaydropSDK, 'assets'>;
const cacheUrl = 'assets/avatar/actors.bin';

/** The baked outfits, loaded once per page and shared by every set (never disposed: the page owns it). */
let baked: Promise<CachedAvatars> | null = null;

/**
 * A set for the given seats: the shared bake plus the seats' custom skins. Hand it to the car views and the podium
 * (`setAvatars`) and never dispose it: they release it after its last actor (src/cars/skins.ts), and its dispose
 * frees only its own custom skins, never the shared bake.
 */
export async function loadDriverAvatars(host?: Host | null, seats: readonly Seat[] = []): Promise<AvatarPlayback> {
  baked ??= loadCachedAvatars(cacheUrl).catch(error => { baked = null; throw error; });
  const bundled = await baked;
  const fallback = new Map<string,string>();
  for (const { seat, avatar } of seats) {
    if (avatar) fallback.set(avatar, DRIVER_IDS[seat % DRIVER_IDS.length]);
  }
  if (!fallback.size) return new class extends AvatarPlayback {
    readonly kits = bundled.kits;
    readonly material = bundled.material;
    has(id: string) { return (DRIVER_IDS as readonly string[]).includes(id); }
    createActor(id: string) { return bundled.createActor(id); }
    dispose() { /* the shared bake stays */ }
  }();
  let custom: AvatarSystem | undefined;
  if (host?.assets?.custom) {
    try {
      const { loadSkinImage, AvatarSystem } = await import('./kit3d/avatar');
      const family = host.assets.custom.forSpec('asset-spec:playdrop/avatar-skin@3.0.0');
      const loaded = await Promise.all([...fallback.keys()].map(async id => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const blob = await Promise.race([
            family.downloadFile({ assetRef:id, role:'primary' }),
            new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 1800); }),
          ]);
          if (!blob) return null;
          const url = URL.createObjectURL(blob);
          try { return { id, image: await loadSkinImage(url) }; }
          finally { URL.revokeObjectURL(url); }
        } catch { return null; }
        finally { clearTimeout(timer); }
      }));
      const images = loaded.filter(entry => entry !== null);
      if (images.length) custom = AvatarSystem.fromDecodedSkins(images, { renderMode:'box' });
    } catch { /* Older hosts and unsupported profile assets use the seat outfit. */ }
  }
  return new class extends AvatarPlayback {
    readonly kits = bundled.kits;
    readonly material = bundled.material;
    /** Whether this playback draws `id` as asked (a bundled outfit, or a custom skin that loaded). */
    has(id: string) { return !!custom?.geometries.has(id) || (DRIVER_IDS as readonly string[]).includes(id); }
    createActor(id: string) {
      return custom?.geometries.has(id) ? custom.createActor(id) : bundled.createActor(fallback.get(id) ?? id);
    }
    dispose() { custom?.dispose(); }
  }();
}
