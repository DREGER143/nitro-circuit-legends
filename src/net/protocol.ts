// Adapted from gameplay_walk_drive_city/src/net/protocol.ts.
export const NET_HZ = 15;
export const NET_BUDGET = { frameBytes: 6000 } as const;
/** Numbers in a packed car (race-link's packCar), and in a packed moment without and with its authority epoch. */
export const CAR_FIELDS = 35;
export const MOMENT_FIELDS = [10, 11] as const;
export type SeatId = 0 | 1 | 2 | 3;
export const localIds = ["host", "guest", "third", "fourth"] as const;

export interface Member {
  id: string;
  session: string;
  name: string;
  seat: SeatId;
  ready: boolean;
  loaded?: boolean;
  away?: boolean;
  connected?: boolean;
  watching?: boolean;
  avatar?: string;
  /** Optional [class, choice] from the seat owner, checked by each receiving game. */
  garage?: unknown;
  leader?: boolean;
}

export interface Membership {
  members: Member[];
  started: boolean;
  startAt?: number;
  round: number;
  /** The seats that race this round, fixed when it is announced (later arrivals watch; a leaver's seat stays). */
  racers?: SeatId[];
  authority: SeatId | null;
  epoch: number;
  ignored: number;
}

export interface RaceFrame {
  t: number;
  epoch: number;
  round: number;
  car: number[] | null;
  /** Packed moments end with their round-local sequence number and simulation time. */
  moments: number[][];
  /** A fresh sender on a reused seat has its own sequence space. */
  stream?: string;
  acks?: Record<string, number>;
  shared?: unknown;
}

// Local delivery context. The relay supplies identity and the room owns the current audience.
export interface ReceivedRaceFrame extends RaceFrame {
  room?: { seat: SeatId; members: readonly Member[]; authorityAt(epoch: number): SeatId | null | undefined };
}

export type Delivery = [seat: SeatId, epoch: number, authority: boolean, body: string];
export interface Batch {
  members?: Membership;
  frames: Delivery[];
}
