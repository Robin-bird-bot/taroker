import { random, randomBelow } from '../engine/random'

/*
 * What comes from the date alone, and is the same for everybody: bounties, and the cards of the day in the shop. Day 0 is
 * 1 January 1970, and a day begins at midnight where somebody is.
 */

/** Which one of a list it is on a day. `slot`: different for everything that is picked on the same day. */
export function ofDay<T>(list: readonly T[], day: number, slot: number): T {
  const [, seed] = random(Math.imul(day, 2654435761) ^ Math.imul(slot + 1, 40503))
  return list[randomBelow(list.length, seed)[0]]
}
/** 0 for a Sunday, up to 6 for a Saturday. */
export const dayOfWeek = (day: number) => (((day + 4) % 7) + 7) % 7
