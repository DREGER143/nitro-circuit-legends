import { FRAME_BUDGETS, isMobileSurface, selectBudget, type FrameBudget } from '../kit3d/budget';

/** A phone that asked for less: the phone budget with the smallest shadow map. */
const LOW_PHONE: FrameBudget = Object.freeze({ ...FRAME_BUDGETS.mobile, shadowMapSize: 512 });

/**
 * The game's detail setting (`params.quality`) as a frame budget. The shared kit knows `auto` and `battery`; this
 * game's `low` is the kit's lighter desktop budget (small shadow map, the phone's detail radius, still 60 fps) and, on
 * a phone, the phone budget with the same small shadow map. `high` and `auto` take the full budget of the surface. The
 * frame guard (guard.ts) then adapts `auto` and `low` to the device. The kit's file is shared: map here.
 */
export function detailBudget(quality = 'auto', mobile = isMobileSurface()): FrameBudget {
  if (quality === 'low' && mobile) return LOW_PHONE;
  return selectBudget(quality === 'low' ? 'battery' : quality, mobile);
}
