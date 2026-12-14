// Review, social and monetization pushes at the race results (switches `reviewPush`, `socialPush`, `monetizationPush`).
// Each switch off removes its interface and SDK calls. Only host, social, ads and shop SDK flows are used, and Race
// again, Next and Menu stay free and responsive whenever a call is missing, slow, refused or fails.
// Flow adapted from gameplay_top_down_action/src/pushes.js and gameplay_team_soccer/src/pushes.ts in this repository.
import { playerText, shareText, type ShareResult } from './push-text';

export interface PushFeatures { reviewPush: boolean; socialPush: boolean; monetizationPush: boolean }
export type OfferId = 'pushShare' | 'pushInvite' | 'pushHelp' | 'pushBuy';
export interface Offer { id: OfferId; label: string; note?: string; price?: string; disabled?: boolean }

/**
 * The one thing for sale: a consumable boost for the next race, the same perfect launch the rewarded ad gives, held
 * longer. Its receipt is consumed when that race starts, so a pack bought just before the page closed is restored.
 */
export const TURBO_PACK = Object.freeze({ kind: 'consumable' as const, sku: 'turbo_start_1', priceCredits: 2 });
/** At most one interstitial per 2.5 minutes, and only at the results between races. */
export const INTERSTITIAL_GAP = 150000;

type Receipt = { id?: unknown; sku?: unknown; kind?: unknown; amount?: unknown; status?: unknown; sourceId?: unknown; buyerId?: unknown };
type Ad = { load?(): Promise<{ status?: string } | undefined>; show?(): Promise<{ status?: string } | undefined> };
export type PushSDK = {
  host?: { phase?: string; language?: string; locale?: string; requestReview?(): Promise<void>; share?(o: { text: string }): Promise<void> };
  app?: { id?: unknown };
  me?: { userId?: unknown; isLoggedIn?: boolean; onAuthChange?(fn: () => void): unknown };
  ads?: { interstitial?: Ad; rewarded?: Ad };
  shop?: {
    purchase?(offer: { kind: string; sku: string; displayName: string; priceCredits: number }): Promise<Receipt>;
    consume?(id: number): Promise<unknown>;
    receipts?(query: { limit: number; offset: number }): Promise<{ receipts?: Receipt[]; pagination?: { hasMore?: boolean } }>;
  };
};

export interface PushOptions {
  features: PushFeatures;
  sdk: () => PushSDK | null;
  /** The game's slug, for the review key outside PlayDrop. */
  gameId: string;
  /** False while PlayDrop pauses or previews the game. */
  playable: () => boolean;
  /** True while this break's results are on screen. */
  atBreak: () => boolean;
  changed?: () => void;
  now?: () => number;
}

export function createPushes({ features, sdk, gameId, playable, atBreak, changed, now = () => performance.now() }: PushOptions) {
  const text = () => playerText(sdk() as never);
  const host = () => sdk()?.host;
  let token = 0, open = false, reviewBreak = false, overlay = false, holding = false, overlayAt = 0;
  let lastInterstitial = -Infinity, help = false, helpUsedAt = -1, paid: number | null = null, note = '', identity: unknown = null;
  // A player choice at this break (share, invite, reward, shop) settles it: a late interstitial then stays closed.
  let acted = false;
  const live = (current: number) => current === token && open && atBreak() && playable() && (host()?.phase ?? 'play') === 'play';
  const refresh = () => changed?.();

  // One shared lock for host overlays. Skip a prompt while another one is open.
  // A held overlay (review, ad, purchase) keeps the player at the results; a pending share never does.
  async function exclusive<T>(call: () => Promise<T> | T, hold = true): Promise<T | undefined> {
    if (overlay) return undefined;
    overlay = true; holding = hold; overlayAt = now(); refresh();
    try { return await call(); }
    finally { overlay = false; holding = false; refresh(); }
  }
  async function tryAd(ad: Ad | undefined, current: number, interstitial = false) {
    try {
      if ((await ad?.load?.())?.status !== 'ready' || !live(current) || overlay || (interstitial && acted)) return undefined;
      return await exclusive(() => ad!.show!());
    } catch { return undefined; /* No ad. Race again stays available. */ }
  }

  function reviewKey() {
    const app = sdk()?.app?.id ?? gameId, player = sdk()?.me?.userId ?? 'guest';
    return 'playdrop.reviewAsked.' + app + '.' + player;
  }
  // Asked as the first results open, alone at that break, so a quick Race again cannot put it over the next race.
  function askReview() {
    const h = host(), request = h?.requestReview;
    if (!features.reviewPush || typeof request !== 'function' || overlay || !playable()) return false;
    try {
      const storage = globalThis.localStorage;
      if (storage.getItem(reviewKey())) return false;
      storage.setItem(reviewKey(), new Date().toISOString());
    } catch { return false; /* Storage failed: never risk asking twice. */ }
    reviewBreak = true;
    void exclusive(async () => { try { await request.call(h); } catch { /* Host declined. */ } });
    return true;
  }

  // A fresh receipt comes straight from this purchase; a restored one must name this player and this game.
  function packOk(receipt: Receipt | undefined, fresh: boolean) {
    const app = sdk()?.app?.id, buyer = sdk()?.me?.userId;
    return !!receipt && receipt.sku === TURBO_PACK.sku && receipt.kind === TURBO_PACK.kind &&
      receipt.amount === TURBO_PACK.priceCredits && receipt.status === 'AUTHORIZED' && Number.isSafeInteger(receipt.id) &&
      (fresh || ((app == null || receipt.sourceId === app) && buyer != null && receipt.buyerId === buyer));
  }
  async function restore() {
    const shop = sdk()?.shop, me = sdk()?.me;
    if (!features.monetizationPush || typeof shop?.receipts !== 'function' || !me?.isLoggedIn) return;
    const who = me.userId;
    identity = who;
    try {
      for (let offset = 0, page = 0; page < 200 && paid == null; page++) {
        const result = await shop.receipts({ limit: 50, offset });
        if (identity !== who) return;
        const found = (result?.receipts ?? []).find(r => packOk(r, false));
        if (found) { paid = found.id as number; refresh(); }
        if (!result?.pagination?.hasMore || !result.receipts?.length) break;
        offset += result.receipts.length;
      }
    } catch { /* Shop unavailable: an unspent pack waits for the next start. */ }
  }

  return {
    get token() { return token; },
    get reviewBreak() { return reviewBreak; },
    /** A host overlay we opened is still up: the results wait for it (at most 30 s). */
    get busy() { return overlay && holding && now() - overlayAt < 30000; },
    get note() { return note; },
    /** Restore an unspent turbo pack now and after sign-in. */
    start() {
      if (!features.monetizationPush) return () => {};
      void restore();
      const off = sdk()?.me?.onAuthChange?.(() => { paid = null; identity = null; refresh(); void restore(); });
      return typeof off === 'function' ? off as () => void : () => {};
    },
    /**
     * The results of a race the player drove. The first finish asks for the review alone; later results offer sharing,
     * help, the shop and a background interstitial.
     */
    enter(finished: boolean) {
      token++; open = true; reviewBreak = false; note = ''; acted = false;
      const current = token;
      if (finished && askReview()) return refresh();
      refresh();
      if (!features.monetizationPush || now() - lastInterstitial < INTERSTITIAL_GAP) return;
      lastInterstitial = now();
      void tryAd(sdk()?.ads?.interstitial, current, true);
    },
    /** Every Race again, Next, Menu or party change leaves the break and invalidates whatever it was waiting for. */
    leave() { if (!open) return; token++; open = false; reviewBreak = false; note = ''; refresh(); },
    /** Turbo layers for the race that starts now (rewarded, bought or both), spent here. */
    takeHelp() {
      const layers = Number(help) + Number(paid != null);
      help = false;
      if (paid != null) {
        const id = paid, shop = sdk()?.shop;
        paid = null;
        // A consume that fails leaves the receipt unspent, so the player gets the turbo again, never loses it.
        void Promise.resolve().then(() => shop?.consume?.(id)).catch(() => {});
      }
      return layers;
    },
    /** Friend actions (Race friends, Challenge) belong to the social switch. */
    get social() { return features.socialPush; },
    offers(canInvite: boolean): Offer[] {
      if (!open || reviewBreak) return [];
      const list: Offer[] = [], t = text();
      if (features.socialPush) {
        if (typeof host()?.share === 'function') list.push({ id: 'pushShare', label: t.share, note: t.shareHelp });
        if (canInvite) list.push({ id: 'pushInvite', label: t.invite, note: t.inviteHelp });
      }
      if (features.monetizationPush) {
        if (typeof sdk()?.ads?.rewarded?.load === 'function') {
          if (help) list.push({ id: 'pushHelp', label: '✓ ' + t.turbo, note: t.turboReady, disabled: true });
          else if (helpUsedAt !== token) list.push({ id: 'pushHelp', label: t.turbo, note: t.turboHelp });
        }
        if (paid != null) list.push({ id: 'pushBuy', label: '✓ ' + t.pack, note: t.packReady, disabled: true });
        else if (typeof sdk()?.shop?.purchase === 'function')
          list.push({ id: 'pushBuy', label: t.pack, note: t.packHelp, price: t.credits(TURBO_PACK.priceCredits) });
      }
      return list;
    },
    /** A player choice at the break that is not a host overlay of ours (Race friends). */
    chose() { acted = true; },
    async share(result: ShareResult) {
      if (!features.socialPush || !open || reviewBreak) return;
      acted = true;
      await exclusive(async () => {
        try { await host()?.share?.({ text: shareText(text(), result) }); } catch { /* Sharing is optional. */ }
      }, false);
    },
    async watch() {
      if (!features.monetizationPush || !open || reviewBreak || help || helpUsedAt === token || overlay) return;
      const current = token;
      acted = true; helpUsedAt = current; note = ''; refresh();
      const result = await tryAd(sdk()?.ads?.rewarded, current);
      if (result?.status === 'completed' && current === token) help = true;
      else if (current === token) { helpUsedAt = -1; note = result ? text().adClosed : text().noAd; }
      refresh();
    },
    async buy() {
      const shop = sdk()?.shop;
      if (!features.monetizationPush || paid != null || !open || reviewBreak || overlay || typeof shop?.purchase !== 'function') return;
      const current = token;
      acted = true; note = ''; refresh();
      await exclusive(async () => {
        try {
          const receipt = await shop.purchase!({ ...TURBO_PACK, displayName: text().pack });
          // Paid is paid: the turbo waits for the next race even if the player has already left the results.
          if (packOk(receipt, true)) paid = receipt.id as number;
          else if (current === token) note = text().cancelled;
        } catch (error) {
          if (current === token) note = (error as { type?: string })?.type === 'user_denied' ? text().cancelled : text().shopUnavailable;
        }
      });
    },
    /** The player's language table, for the race's own unranked line. */
    text,
  };
}
export type Pushes = ReturnType<typeof createPushes>;
