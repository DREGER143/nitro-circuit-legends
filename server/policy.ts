import type { SeatId } from "../src/net/protocol";
import type { Membership } from "../src/net/protocol";
export function elect(state: Membership, last: Map<SeatId, number>, hidden: Set<SeatId>, now: number, firstStart = state.startAt) {
  let next: SeatId | null = null,
    changed = false;
  for (const m of state.members) {
    const away =
      hidden.has(m.seat) || (!!firstStart && now - Math.max(last.get(m.seat) ?? 0, firstStart) >= 800);
    if (!!m.away !== away) {
      m.away = away;
      changed = true;
    }
    // A racer of the round runs it. A watcher (who joined after the grid was built and has no car in the race)
    // only takes over when no racer is here.
    if (!away && !m.watching && (next === null || m.seat < next)) next = m.seat;
  }
  if (next === null) for (const m of state.members) if (!m.away && (next === null || m.seat < next)) next = m.seat;
  if (next !== state.authority) {
    state.authority = next;
    state.epoch++;
    changed = true;
  }
  return changed;
}
export class FrameRate {
  private times: number[] = [];
  ignored = 0;
  accept(now: number) {
    while (this.times.length && this.times[0] <= now - 1000) this.times.shift();
    if (this.times.length >= 20) {
      this.ignored++;
      return false;
    }
    this.times.push(now);
    return true;
  }
}
