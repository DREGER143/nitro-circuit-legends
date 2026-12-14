// Swapping the chosen car into seat zero preserves the mix, even on a full grid.
export function soloGrid(count: number, round: number, player: number) {
  const first = round % count;
  return (seat: number) => {
    const variant = (seat + first) % count;
    if (variant === first) return player;
    return variant === player ? first : variant;
  };
}

/** Page-local rotation. Title and film previews do not consume a race or cup. */
export class VehicleRotation {
  private round = -1;
  private cup = -1;
  constructor(private readonly variants: readonly string[], private readonly choice: string) {}

  grid(round: number, playerRound: number, choice = this.choice) {
    const named = this.variants.indexOf(this.variants.includes(this.choice) ? this.choice : choice);
    return soloGrid(this.variants.length, round, named < 0 ? playerRound % this.variants.length : named);
  }

  nextPlayer(inCup: boolean) {
    return this.variants[this.grid(this.round + 1, inCup ? this.cup + 1 : this.round + 1)(0)];
  }

  next(inCup: boolean, newCup: boolean, choice?: string) {
    this.round++;
    if (inCup && (newCup || this.cup < 0)) this.cup++;
    return this.grid(this.round, inCup ? this.cup : this.round, choice);
  }
}

/** CPU seats for the grid the page is building. */
export function cpuSeats(grid: number, occupied: number[], starters: readonly number[]) {
  const seats = starters.filter(seat => !occupied.includes(seat));
  for (let seat = 0; seats.length < grid - occupied.length; seat++) {
    if (!occupied.includes(seat) && !starters.includes(seat)) seats.push(seat);
  }
  return seats;
}
