import type { UiFrame } from '../seams/ui';

export function bySeat<T extends { seat: number }>(rows: readonly T[], seat: number) {
  for (let i = 0; i < rows.length; i++) if (rows[i].seat === seat) return rows[i];
}
export function resultKind(f: UiFrame, seat: number) {
  return bySeat(f.results, seat)?.kind ?? bySeat(f.racers, seat)?.kind;
}
export function byPlace<T extends { position: number }>(rows: readonly T[], place: number) {
  for (let i = 0; i < rows.length; i++) if (rows[i].position === place) return rows[i];
}

// The grid and official standings can arrive independently. Do not paint seats from a disabled CPU field.
function humanRows<T extends { seat: number; position: number }>(rows: readonly T[], cpu: number) {
  const people = rows.filter(row => !(cpu & (1 << row.seat)));
  return people.map(row => {
    let position = 1;
    for (const other of people) if (other.position < row.position) position++;
    return position === row.position ? row : { ...row, position };
  });
}

/** Ignore stale mode-specific values when a preview changes rules with a frame still on screen.
 * Ordinary race frames pass through without copying the roster or HUDs. */
export function visibleRaceFrame(input: UiFrame): UiFrame {
  let f = input;
  if (!f.switches.rivals) {
    let cpu = 0;
    for (const car of f.racers) if (car.kind === 'cpu') cpu |= 1 << car.seat;
    for (const row of f.results) if (row.kind === 'cpu') cpu |= 1 << row.seat;
    if (cpu) {
      const racers = humanRows(f.racers, cpu);
      f = { ...f, racers, results: humanRows(f.results, cpu),
        cup: f.cup && { ...f.cup, standings: humanRows(f.cup.standings, cpu) },
        huds: f.huds.map(h => ({ ...h, racers: racers.length, position: bySeat(racers, h.seat)?.position ?? h.position })) };
    }
  }
  if (!f.switches.localParty && f.huds.length > 1) {
    f = { ...f, huds: [{ ...f.huds[0], rect: { x: 0, y: 0, w: 1, h: 1 } }] };
  }
  if (!f.switches.elimination) {
    if (f.racers.some(c => c.out)) f = { ...f, racers: f.racers.map(c => c.out ? { ...c, out: false } : c) };
    if (f.results.some(r => r.outLap !== null))
      f = { ...f, results: f.results.map(r => r.outLap !== null ? { ...r, outLap: null } : r) };
    const partyWatching = f.switches.party && f.lobby.state === 'watching';
    if (f.huds.some(h => h.out || (!partyWatching && h.watching !== null) || h.danger))
      f = { ...f, huds: f.huds.map(h => ({ ...h, out: false, watching: partyWatching ? h.watching : null, danger: false })) };
  }
  return f;
}
