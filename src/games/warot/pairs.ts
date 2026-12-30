import type { Seat } from '../../engine/turns'

/*
 * Who meets whom in a tournament. Those who have met least often meet next. With an odd number the one who has rested
 * least often rests. With four players everybody has met everybody after three rounds.
 */

export type Pair = [Seat, Seat]
export interface Pairs {
  pairs: Pair[]
  rests: Seat | null
}
/** What has been so far. */
export interface Past {
  /** How often two of them have met, by `pairKey`. */
  met: Record<string, number>
  /** How often each of them has rested. */
  rested: number[]
  /** Who met and who rested in the round before. */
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
export function pairUp(seats: Seat[], { met, rested, last }: Past): Pairs {
  const lastKeys = last.pairs.map(pairKey)
  /** Resting counts most, then how often they have met, then not to meet twice in a row. */
  const costOf = ({ pairs, rests }: Pairs) => {
    const resting = rests === null ? 0 : rested[rests] * 1000 + (last.rests === rests ? 300 : 0)
    return pairs.reduce((sum, pair) => sum + (met[pairKey(pair)] ?? 0) * 20 + (lastKeys.includes(pairKey(pair)) ? 10 : 0), resting)
  }
  // The last seat rests first.
  const all: Pairs[] = seats.length % 2 === 0 ? ways(seats).map((pairs) => ({ pairs, rests: null })) : seats.toReversed().flatMap((rests) => ways(seats.filter((seat) => seat !== rests)).map((pairs) => ({ pairs, rests })))
  return all.reduce((best, each) => (costOf(each) < costOf(best) ? each : best))
}
