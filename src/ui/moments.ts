import type { UiFrame, UiHud, UiMoment } from '../seams/ui';

export function priority(type: UiMoment['type'], own = true) {
  switch (type) {
    case 'eliminated': return own ? 7 : 2;
    case 'finish': return 6;
    case 'finalLap': return 5;
    case 'startBoost': return 4.5;
    case 'go': return 4;
    case 'lap': return 3;
    case 'overtake':
    case 'overtaken': return 1;
    default: return 0;
  }
}

/** Last event of the highest eligible priority. Lower-priority events never form a backlog. */
export function newestMoment(events: readonly UiMoment[], h: UiHud, active: number, elimination = true) {
  let selected: UiMoment | undefined;
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    if (!elimination && event.type === 'eliminated') continue;
    const own = event.seat === h.seat;
    if (!own && event.type !== 'go' && event.type !== 'eliminated') continue;
    if (h.out && event.type !== 'eliminated') continue;
    const rank = priority(event.type, own);
    if (!rank || rank < active || (event.type === 'lap' && h.lastLap === null)) continue;
    active = rank;
    selected = event;
  }
  return selected;
}

export function lapSplit(last: number, previousBest: number) {
  const diff = Math.round((last - previousBest) * 100);
  return (diff < 0 ? '−' : '+') + (Math.abs(diff) / 100).toFixed(2);
}

/** Results may contain estimated times. Only compare adjacent racers who actually crossed. */
export function photoRunner(frame: UiFrame, finished = 0) {
  let runner = -1, latest = -Infinity;
  for (let i = 0; i < frame.racers.length; i++) {
    const racer = frame.racers[i];
    if (racer.finished) finished |= 1 << racer.seat;
  }
  for (let i = 1; i < frame.results.length; i++) {
    const a = frame.results[i - 1], b = frame.results[i];
    if (a.estimated || b.estimated || a.time === null || b.time === null || b.position !== a.position + 1 ||
        !(finished & (1 << a.seat)) || !(finished & (1 << b.seat))) continue;
    const delta = b.time - a.time;
    if (delta >= 0 && delta <= .15 + 1e-9 && b.time >= latest) {
      runner = i; latest = b.time;
    }
  }
  return runner;
}

/** Local clocks are exact even while the official result sheet is still pending. */
export function photoOpponent(huds: readonly UiHud[], own: UiHud) {
  if (own.finishTime === null) return;
  let latest: UiHud | undefined;
  for (let i = 0; i < huds.length; i++) {
    const h = huds[i];
    if (h.finishTime === null || Math.abs(h.position - own.position) !== 1) continue;
    if (Math.abs(h.finishTime - own.finishTime) <= .15 + 1e-9 &&
        (!latest || h.finishTime >= latest.finishTime!)) latest = h;
  }
  return latest;
}
