/** Seats are numbered from 0. Going up by one is one place to the left. */
export type Seat = number
/**
 * Whoever only looks on, wherever something asks for whose eyes it is. They have no seat, so everything hidden is
 * somebody else's to them, and they only ever see what lies open to everyone who plays.
 */
export const WATCHER: Seat = -1

export const leftOf = (seat: Seat, seats: number): Seat => (seat + 1) % seats

/** The first seat, starting at `from` and going left, that can act. Null when nobody can. */
export function firstAble(from: Seat, seats: number, able: (seat: Seat) => boolean): Seat | null {
  for (let step = 0; step < seats; step++) {
    const seat = (from + step) % seats
    if (able(seat)) return seat
  }
  return null
}
