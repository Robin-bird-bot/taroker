import { TIERS, type SkyLevel, type SkySettings, type SkyWay } from './settings'

/*
 * How likely each kind of Constellation is. Two choices make the chances: how they move from round to round, and how
 * wild the sky is. See docs/rules/CONSTELLATIONS.md, "How often each kind comes".
 */

/** Percent for each kind, in the order of `TIERS`. */
export type Odds = readonly number[]

const INCREASING: Odds[] = [
  [100, 0, 0, 0, 0],
  [74, 20, 3, 2, 1],
  [53, 30, 9, 5, 3],
  [37, 33, 17, 8, 5],
  [27, 34, 23, 10, 6],
]
/** Every round starts as Basic and may climb from kind to kind, with these chances. */
function climbing(steps: number[]): Odds {
  let left = 100
  const odds = steps.map((step) => {
    const stays = left * (1 - step)
    left *= step
    return stays
  })
  return [...odds, left]
}
const BY_ROUND: Record<SkyWay, (round: number) => Odds> = {
  set: () => [75, 15, 6, 3, 1],
  increasing: (round) => INCREASING[Math.min(round, INCREASING.length) - 1],
  ascending: () => climbing([0.25, 0.35, 0.25, 0.3]),
  mixed: (round) => {
    const more = Math.min(round, 8) - 1
    return climbing([0.25 + 0.07 * more, 0.35 + 0.04 * more, 0.25 + 0.03 * more, 0.3 + 0.02 * more])
  },
}

interface Level {
  /** What each kind's chance is multiplied by. */
  times: readonly number[]
  /** How much of what was Basic goes to each of the rare kinds. */
  lift: readonly number[]
  /** How many of the Basic ones are a Cloudy Sky. */
  cloudy: number
}
const LEVELS: Record<SkyLevel, Level> = {
  calm: { times: [1, 0.1, 0.06, 0.05, 0.05], lift: [0, 0, 0, 0], cloudy: 0.5 },
  normal: { times: [1, 1, 1, 1, 1], lift: [0, 0, 0, 0], cloudy: 4 / 29 },
  wild: { times: [0.62, 1.1, 1.35, 1.4, 1.4], lift: [0.26, 0.08, 0.03, 0.01], cloudy: 0.08 },
  chaos: { times: [0.03, 0.75, 1.25, 1.5, 1.5], lift: [0.6, 0.25, 0.08, 0.04], cloudy: 0.04 },
}

/** The chance of each kind in a round. What is switched off goes to the others. */
export function oddsIn({ way, level, kinds, own }: SkySettings, round: number): Odds {
  const base = BY_ROUND[way](round)
  const { times, lift } = LEVELS[level]
  const odds = TIERS.map((tier, i) => (!kinds.includes(tier) ? 0 : own ? own[i] : base[i] * times[i] + (i > 0 ? base[0] * lift[i - 1] : 0)))
  const sum = odds.reduce((a, b) => a + b, 0)
  // Nothing left at all: the first kind that is on comes every time.
  if (sum <= 0) return TIERS.map((tier) => (tier === TIERS.find((each) => kinds.includes(each)) ? 100 : 0))
  return odds.map((each) => (each / sum) * 100)
}
/** How many of the Basic ones are a Cloudy Sky, from 0 to 1. */
export const cloudyShare = ({ level, own }: SkySettings) => LEVELS[own ? 'normal' : level].cloudy
/** Whether the chances differ from round to round. */
export const movesByRound = ({ way, own }: SkySettings) => !own && (way === 'increasing' || way === 'mixed')
