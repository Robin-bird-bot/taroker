import type { Sample } from './measure'

/** Everything that was counted about one thing so far. Adding two of them up gives the same as counting all of it at once. */
export interface Tally {
  /** Situations, each played for both players. */
  n: number
  /** Sums, and sums of squares, of how much better it went with the thing. */
  round: [number, number] | null
  game: [number, number]
  used: number
  wonWith: number
  of: number
  /** For two things at once: how much more or less they did than each by itself. */
  extra?: [number, number]
}
export const none = (hasRounds: boolean): Tally => ({ n: 0, round: hasRounds ? [0, 0] : null, game: [0, 0], used: 0, wonWith: 0, of: 0 })

export function count(tally: Tally, { round, game, used, wonWith, of, extra }: Sample): Tally {
  return {
    n: tally.n + 1, round: tally.round && [tally.round[0] + round!, tally.round[1] + round! ** 2], game: [tally.game[0] + game, tally.game[1] + game ** 2],
    used: tally.used + used, wonWith: tally.wonWith + wonWith, of: tally.of + of, ...(extra !== undefined && { extra: both(tally.extra ?? [0, 0], [extra, extra ** 2]) }),
  }
}
function both(a: [number, number], b: [number, number]): [number, number] {
  return [a[0] + b[0], a[1] + b[1]]
}
export const addUp = (a: Tally, b: Tally): Tally => ({
  n: a.n + b.n, round: a.round && b.round && both(a.round, b.round), game: both(a.game, b.game), used: a.used + b.used, wonWith: a.wonWith + b.wonWith, of: a.of + b.of,
  ...((a.extra || b.extra) && { extra: both(a.extra ?? [0, 0], b.extra ?? [0, 0]) }),
})

/** In points of a hundred: how much it changes, and how far that may be off, 19 times out of 20. */
export interface Change {
  by: number
  give: number
}
export function changeOf(n: number, [sum, squares]: [number, number]): Change {
  const mean = sum / Math.max(1, n)
  const spread = Math.sqrt(Math.max(0, squares / Math.max(1, n) - mean ** 2) / Math.max(1, n - 1))
  return { by: 100 * mean, give: n < 30 ? 99 : 196 * spread }
}
/** What is known about one thing after all of it. */
export interface Result {
  name: string
  n: number
  round: Change | null
  game: Change
  /** How often it was used when somebody had it, in percent, and how often the round was won then. */
  used: number
  wonWith: number | null
  /** For two things at once: more than each by itself, or less. */
  extra?: Change
}
export const resultOf = (name: string, { n, round, game, used, wonWith, of, extra }: Tally): Result => ({
  name, n, round: round && changeOf(n, round), game: changeOf(n, game), used: (100 * used) / Math.max(1, of), wonWith: round && used > 0 ? (100 * wonWith) / used : null, ...(extra && { extra: changeOf(n, extra) }),
})

/** As exact as it has to be: within one point for the round and one and a half for the game. */
export const ROUND_GIVE = 1
export const GAME_GIVE = 1.5
export const isExact = ({ round, game }: Result, times = 1) => (!round || round.give <= ROUND_GIVE * times) && game.give <= GAME_GIVE * times
