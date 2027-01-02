import type { Side, Stats, Sum } from './stats'

/*
 * Makes something of the sums in the stats: rates, orders, and what stands out. Only numbers and names come from here, and the
 * page puts them into words. See docs/STATS.md.
 */

export type Against = 'all' | 'people' | 'bots'
/** Under so many uses a win rate says little. */
export const FEW = 10
/** What stands out was used in at least so many rounds. */
const ENOUGH = 20
/** So many average rounds are mixed in for the order, so that 9 of 10 does not beat 60 of 80. */
const MIXED_IN = 12

const sides = (stats: Stats, against: Against): Side[] => (against === 'all' ? [stats.people, stats.bots] : [stats[against]])
const sumOf = (sums: readonly (Sum | undefined)[]): Sum => sums.reduce<Sum>((all, each) => (each ? [all[0] + each[0], all[1] + each[1]] : all), [0, 0])
export const rateOf = ([rounds, won]: Sum) => (rounds > 0 ? won / rounds : 0)

export const roundsOf = (stats: Stats, against: Against = 'all'): Sum => sumOf(sides(stats, against).map(({ rounds }) => rounds))
export const whenOf = (stats: Stats, name: string): Sum => sumOf(sides(stats, 'all').map(({ when }) => when[name]))

export interface Row {
  kind: string
  id: string
  /** How often: rounds, or hands that were played. */
  used: number
  rate: number
  isFew: boolean
}
const allUsed = (stats: Stats, kind: string, against: Against): [id: string, sum: Sum][] => {
  const all = sides(stats, against)
  return [...new Set(all.flatMap(({ used }) => Object.keys(used[kind] ?? {})))].map((id) => [id, sumOf(all.map(({ used }) => used[kind]?.[id]))])
}
/** Everything of these kinds that was used, most used or best first. */
export function rowsOf(stats: Stats, kinds: readonly string[], against: Against, order: 'used' | 'best'): Row[] {
  const average = rateOf(roundsOf(stats, against))
  return kinds
    .flatMap((kind) =>
      allUsed(stats, kind, against).map(([id, sum]) => ({
        kind, id, rate: rateOf(sum), isFew: sum[0] < FEW,
        used: kind === 'hand' ? sides(stats, against).reduce((times, { hands }) => times + (hands[id] ?? 0), 0) : sum[0],
        place: (sum[1] + average * MIXED_IN) / (sum[0] + MIXED_IN),
      })),
    )
    .sort((a, b) => (order === 'used' ? b.used - a.used : Number(a.isFew) - Number(b.isFew) || b.place - a.place))
    .map(({ place: _, ...row }) => row)
}

/** How often a card was put in a lane, and how often that round was won. `nth`: 0 for all, or 1, 2 and 3 for the first cards of a round. */
export function laneOf(stats: Stats, rank: number, lane: number, nth: number, against: Against): Sum {
  const which = nth === 0 ? [0, 1, 2, 3] : [nth - 1]
  return sumOf(sides(stats, against).flatMap(({ lanes }) => which.map((each) => lanes[`${rank}.${each}.${lane}`])))
}
export const lanesOf = (stats: Stats, rank: number, nth: number, against: Against) => [0, 1, 2].map((lane) => laneOf(stats, rank, lane, nth, against))
export const hitsOf = (stats: Stats, against: Against) => [0, 1, 2].map((lane) => sides(stats, against).reduce((sum, { hits }) => sum + hits[lane], 0))

/** Two or three things worth knowing. The best one is above the average, and the worst one below it. */
export function standsOut(stats: Stats, kinds: readonly string[], ranks: number): { best?: Row; worst?: Row; habit?: { rank: number; lane: number; share: number } } {
  const average = rateOf(roundsOf(stats))
  const often = rowsOf(stats, kinds, 'all', 'used')
    .filter(({ used }) => used >= ENOUGH)
    .sort((a, b) => b.rate - a.rate)
  const [best, worst] = [often[0], often.at(-1)]
  let habit: { rank: number; lane: number; share: number } | undefined
  for (let rank = 0; rank < ranks; rank++) {
    const times = lanesOf(stats, rank, 0, 'all').map(([rounds]) => rounds)
    const all = times.reduce((sum, each) => sum + each, 0)
    if (all < ENOUGH) continue
    times.forEach((each, lane) => {
      if (each / all > Math.max(0.5, habit?.share ?? 0)) habit = { rank, lane, share: each / all }
    })
  }
  return { ...(best && best.rate > average && { best }), ...(worst && worst.rate < average && { worst }), ...(habit && { habit }) }
}
