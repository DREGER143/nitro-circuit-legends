import type { CupView, ResultRow } from '../seams/race';

type Finish = Pick<ResultRow, 'seat' | 'position'>;

/** A cup's finished races as a party shares them: per race `[seat, position, ...]`, and who sits in each seat. */
export interface CupShare {
  rounds: number[][];
  owners: string[];
}

export class Cup {
  private rounds: Finish[][] = [];
  /** Who has each seat (a member's id, a CPU driver's): a seat that changes hands starts from nothing. */
  private owners: string[] = [];

  constructor(readonly races: number, private readonly pointsTable: readonly number[]) {}

  addRace(results: readonly Finish[], round = this.rounds.length) {
    // A page can finish a later round before it learns the earlier scores.
    if (round < 0 || round >= this.races) return;
    while (this.rounds.length < round) this.rounds.push([]);
    this.rounds[round] = results.map(({ seat, position }) => ({ seat, position }));
  }

  private rank(rounds: readonly (readonly Finish[])[]): CupView['standings'] {
    const totals = new Map<number, number>();
    for (const round of rounds) for (const { seat, position } of round) {
      totals.set(seat, (totals.get(seat) ?? 0) + (this.pointsTable[position - 1] ?? 0));
    }
    const last = new Map(rounds.at(-1)?.map(r => [r.seat, r.position]));
    return [...totals].sort(([a, x], [b, y]) => y - x || (last.get(a) ?? Infinity) - (last.get(b) ?? Infinity) || a - b)
      .map(([seat, points], i) => ({ seat, points, position: i + 1 }));
  }

  standings() { return this.rank(this.rounds); }

  /** Preview the just-finished race before Next records it. Rendering never changes the score. */
  view(race: number, closed: boolean, results: readonly Finish[]): CupView {
    const rounds = closed && race === this.rounds.length ? [...this.rounds, results] : this.rounds;
    return { race, races: this.races, final: closed && race === this.races - 1, standings: this.rank(rounds) };
  }

  next(): 'race' | 'podium' { return this.rounds.length >= this.races ? 'podium' : 'race'; }

  /** The entrants of the race about to start. Points belong to a person, not to the seat they sat in. */
  seat(entrants: readonly { seat: number; id: string }[]) {
    for (const e of entrants) {
      const before = this.owners[e.seat];
      if (before !== undefined && before !== e.id) {
        for (const round of this.rounds) {
          const i = round.findIndex(f => f.seat === e.seat);
          if (i >= 0) round.splice(i, 1);
        }
      }
      this.owners[e.seat] = e.id;
    }
  }

  /** The finished races, for a party's authority to share (a new object each call: it is sent as it is). */
  share(): CupShare {
    return { rounds: this.rounds.map(r => r.flatMap(f => [f.seat, f.position])), owners: Array.from(this.owners, o => o ?? '') };
  }

  /** The authority's finished races replace this page's (a page that joined mid-cup has none of its own). */
  restore(shared: CupShare) {
    this.rounds = shared.rounds.slice(0, this.races).map(r => {
      const round: Finish[] = [];
      for (let i = 0; i + 1 < r.length; i += 2) round.push({ seat: r[i], position: r[i + 1] });
      return round;
    });
    this.owners = [];
    shared.owners.forEach((o, seat) => { if (o) this.owners[seat] = o; });
  }

  reset() {
    this.rounds = [];
    this.owners = [];
  }
}
