/** Seats are numbered from 0. Going up by one is one place to the left. */
export type Seat = number

export const leftOf = (seat: Seat, seats: number): Seat => (seat + 1) % seats

/** The first seat, starting at `from` and going left, that can act. Null when nobody can. */
export function firstAble(from: Seat, seats: number, able: (seat: Seat) => boolean): Seat | null {
  for (let step = 0; step < seats; step++) {
    const seat = (from + step) % seats
    if (able(seat)) return seat
  }
  return null
}
