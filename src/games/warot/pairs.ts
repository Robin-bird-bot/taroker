import type { Seat } from '../../engine/turns'

/*
 * Who meets whom in a tournament. Those who have met least often meet next. With an odd number one of them is left over, and
 * the Reaper comes to play them: whoever has faced him least often. Once everybody has had their turn with everybody else,
 * it begins again from the start: after three rounds with four players, after seven with seven or eight.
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

/** Every way to make pairs of an even number of players, in the order they sit. With `may`, only out of pairs that it lets through. */
function ways(seats: Seat[], may: (pair: Pair) => boolean = () => true): Pair[][] {
  if (seats.length === 0) return [[]]
  const [one, ...rest] = seats
  return rest.filter((two) => may([one, two])).flatMap((two) => ways(rest.filter((seat) => seat !== two), may).map((others): Pair[] => [[one, two], ...others]))
}

/** Whether these pairs can be shared out over rounds in which everybody plays. */
function canAllMeet(seats: Seat[], left: readonly string[]): boolean {
  if (left.length === 0) return true
  const open = new Set(left)
  return ways(seats, (pair) => open.has(pairKey(pair)))
    .map((pairs) => pairs.map(pairKey))
    .some((keys) => keys.includes(left[0]) && canAllMeet(seats, left.filter((key) => !keys.includes(key))))
}

/** In the pairs the Reaper is a player like the others. */
const HE = -1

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
  const costs = all.map(costOf)
  const best = all.filter((_, i) => costs[i] === Math.min(...costs))

  // Of those that are equally good, one after which everybody can still meet whoever is left. Otherwise, with six players
  // for example, two groups of three could be left over that have only met the others.
  const everyone = seats.length % 2 === 0 ? seats : [HE, ...seats]
  const often = (pair: Pair) => (pair[0] === HE ? faced[pair[1]] : (met[pairKey(pair)] ?? 0))
  const possible = everyone.flatMap((one, i) => everyone.slice(i + 1).map((two): Pair => [one, two]))
  const least = Math.min(...possible.map(often))
  const left = possible.filter((pair) => often(pair) === least).map(pairKey)
  const isEven = new Set(everyone.map((seat) => possible.filter((pair) => pair.includes(seat) && often(pair) === least).length)).size === 1
  const good = isEven && best.find(({ pairs, odd }) => {
    const now = [...pairs, ...(odd === null ? [] : [[HE, odd] as Pair])].map(pairKey)
    return canAllMeet(everyone, left.filter((key) => !now.includes(key)))
  })
  return good || best[0]
}
