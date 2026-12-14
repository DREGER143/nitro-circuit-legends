// The drivers' avatars: eight official `playdrop-avatar-skin@3` outfits in assets/avatar/, copied unchanged from
// apps/templates/gameplay_walk_drive_city/assets/avatar/ (see that template's AVATAR-PROVENANCE.md: drawn for the
// official @playdrop/avatar 0.3.5 rig), one per seat for CPU drivers. A person drives as their own avatar when the
// game has it.
export const DRIVER_SKINS = [
  "player-male",
  "civ-casual-f",
  "civ-jogger-m",
  "player-female",
  "civ-worker-m",
  "civ-jogger-f",
  "civ-casual-m",
  "civ-worker-f",
] as const;

/** Skin id of a seat's driver: the person's avatar ref when given, else the seat's outfit. */
export function driverSkin(seat: number, avatar?: string): string {
  return avatar || DRIVER_SKINS[((seat % DRIVER_SKINS.length) + DRIVER_SKINS.length) % DRIVER_SKINS.length];
}

/** URLs of the bundled outfits, relative to the game's page. */
export function driverSkinUrls(base = "assets/avatar/"): Record<string, string> {
  return Object.fromEntries(DRIVER_SKINS.map(id => [id, `${base}${id}.png`]));
}

/**
 * The skin a seat's driver shows: the person's own (`requested`) once the game's avatars hold it, else the seat's
 * assigned outfit (never another seat's, never the first bundled one). Avatars that can say what they hold implement
 * `has(id)`; without it a bundled outfit is shown as asked and anything else is trusted to the avatars.
 */
export function shownSkin(seat: number, requested: string, avatars: { has?(id: string): boolean }): string {
  if (avatars.has) return avatars.has(requested) ? requested : driverSkin(seat);
  return requested || driverSkin(seat);
}

/**
 * Who still draws with which avatar set. Every actor the car views and the podium build is counted against the set it
 * came from; the set handed over last (`adopt`) is the current one. A superseded set is disposed by the views the
 * moment its last actor goes, so a long party never accumulates sets. Whoever hands a set over must never dispose it.
 */
const ledger = new Map<object, { actors: number; current: boolean; dispose(): void }>();
type Playback = { dispose(): void };

function entryOf(set: Playback) {
  let e = ledger.get(set);
  if (!e) ledger.set(set, (e = { actors: 0, current: false, dispose: () => set.dispose() }));
  return e;
}
function settle(set: object): void {
  const e = ledger.get(set);
  if (!e || e.current || e.actors > 0) return;
  ledger.delete(set);
  e.dispose();
}

/** The set handed over most recently becomes current; older ones without actors are disposed now. */
export function adoptAvatars(set: Playback): void {
  const mine = entryOf(set);
  if (mine.current) return;
  for (const [other, e] of ledger) {
    if (other === set || !e.current) continue;
    e.current = false;
    settle(other);
  }
  mine.current = true;
}
/** One more actor drawn from `set`. */
export function retainAvatars(set: Playback): void {
  entryOf(set).actors++;
}
/** One actor from `set` gone; a superseded set goes with its last actor. */
export function releaseAvatars(set: Playback): void {
  const e = ledger.get(set);
  if (!e) return;
  e.actors = Math.max(0, e.actors - 1);
  settle(set);
}
/** Avatar sets still alive (for tests): the current one and superseded ones with actors. */
export function liveAvatarSets(): number {
  return ledger.size;
}
