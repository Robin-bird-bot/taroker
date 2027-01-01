import { random, type Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { pairKey, type Pair } from './pairs'
import type { Lot } from './state'

/*
 * Who sits together at an auction of a tournament. With six players or more there are two auctions at the same time, for
 * half of them each. Those who have sat together least often come together, except that players who are tied on a lot stay
 * with each other, so that it can be settled.
 */

const TWO_FROM = 6

const pairsOf = (seats: Seat[]): string[] => seats.flatMap((one, i) => seats.slice(i + 1).map((two): Pair => [one, two])).map(pairKey)
/** Every way to pick so many of them. */
const some = (seats: Seat[], count: number): Seat[][] =>
  count === 0 ? [[]] : seats.flatMap((one, i) => some(seats.slice(i + 1), count - 1).map((rest) => [one, ...rest]))
export const biddersOf = ({ bids }: Lot) => [...new Set(bids.map(({ by }) => by))]

/** What has been so far. */
export interface Before {
  /** How often two of them have sat together, by `pairKey`. */
  together: Record<string, number>
  /** How it was the last time. */
  last: Seat[][]
  /** Lots that were tied. */
  tied: Lot[]
}
export function halls(seats: Seat[], { together, last, tied }: Before, seed: Seed): [Seat[][], Seed] {
  if (seats.length < TWO_FROM) return [[seats], seed]
  const before = last.flatMap(pairsOf)
  let best: { halls: Seat[][]; cost: number } | null = null
  for (const one of some(seats, Math.floor(seats.length / 2))) {
    const both = [one, seats.filter((seat) => !one.includes(seat))]
    let cost: number
    ;[cost, seed] = random(seed)
    for (const pair of both.flatMap(pairsOf)) cost += (together[pair] ?? 0) ** 2 * 4 + (before.includes(pair) ? 5 : 0)
    for (const lot of tied) if (new Set(biddersOf(lot).map((seat) => one.includes(seat))).size > 1) cost += 900
    if (!best || cost < best.cost) best = { halls: both, cost }
  }
  return [best!.halls, seed]
}
/** One more time that these sat together. */
export const sitTogether = (together: Record<string, number>, now: Seat[][]) =>
  now.flatMap(pairsOf).reduce((sum, key) => ({ ...sum, [key]: (sum[key] ?? 0) + 1 }), together)
