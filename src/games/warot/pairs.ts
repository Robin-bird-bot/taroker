import type { Seat } from '../../engine/turns'

/*
 * Who meets whom in a tournament. Those who have met least often meet next. With an odd number one of them is left over, and
 * the Reaper comes to play them: whoever has faced him least often. With four players everybody has met everybody after
 * three rounds.
 */

export type Pair = [Seat, Seat]
export interface Pairs {
  pairs: Pair[]
  /** Who is left over and faces the Reaper. */
  odd: Seat | null
}
/** What has been so far. */
export interface Past {
  /** How often two of them have met, by `pairKey`. */
  met: Record<string, number>
  /** How often each of them has faced the Reaper. */
  faced: number[]
  /** The same for the round before. */
  last: Pairs
}
export const pairKey = ([a, b]: Pair) => (a < b ? `${a}-${b}` : `${b}-${a}`)

/** Every way to make pairs of an even number of players, in the order they sit. */
function ways(seats: Seat[]): Pair[][] {
  if (seats.length === 0) return [[]]
  const [one, ...rest] = seats
  return rest.flatMap((two) => ways(rest.filter((seat) => seat !== two)).map((others): Pair[] => [[one, two], ...others]))
}

/** `seats` are the players who still have cards, at least two of them. */
export function pairUp(seats: Seat[], { met, faced, last }: Past): Pairs {
  const lastKeys = last.pairs.map(pairKey)
  /** The Reaper counts most, then how often they have met, then not to meet twice in a row. */
  const costOf = ({ pairs, odd }: Pairs) => {
    const reaping = odd === null ? 0 : faced[odd] * 1000 + (last.odd === odd ? 300 : 0)
    return pairs.reduce((sum, pair) => sum + (met[pairKey(pair)] ?? 0) * 20 + (lastKeys.includes(pairKey(pair)) ? 10 : 0), reaping)
  }
  // The last seat faces him first.
  const all: Pairs[] = seats.length % 2 === 0 ? ways(seats).map((pairs) => ({ pairs, odd: null })) : seats.toReversed().flatMap((odd) => ways(seats.filter((seat) => seat !== odd)).map((pairs) => ({ pairs, odd })))
  return all.reduce((best, each) => (costOf(each) < costOf(best) ? each : best))
}
