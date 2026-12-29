import { random, shuffle, type Seed } from '../../engine/random'
import { BY_TIER, tierOf, type ConstellationId } from './constellations'
import { cloudyShare, oddsIn } from './odds'
import { TIERS, type SkySettings, type Tier } from './settings'
import type { TarokerState } from './state'

/*
 * Which Constellation comes next. First chance says which kind it is, and then the next one of that kind comes, out of
 * a bag that is only filled again once it is empty. Cloudy Sky is in no bag: it has a chance of its own.
 */

/** Where the next Constellations come from. It is secret, so no view shows any of it. */
export interface Skies {
  /** What is left in each bag, the next one first. */
  bags: Partial<Record<Tier, ConstellationId[]>>
  /** These come before any others, whatever the chances are. For trying things out. */
  next: ConstellationId[]
  /** The one before, and how many times in a row it has been cloudy. */
  last: ConstellationId | null
  clouds: number
}
export const newSkies = (next: ConstellationId[] = []): Skies => ({ bags: {}, next, last: null, clouds: 0 })

const CLOUDY: ConstellationId = 'cloudy-sky'
/** A sky that is cloudy this often may be cloudy twice in a row. */
const OFTEN = { from: 0.4, chance: 0.6, inARow: 2 }

type Source = Pick<TarokerState, 'skies' | 'seed' | 'players'> & { settings: { sky: SkySettings } }

/** Takes the next Constellation for this round. */
export function drawSky({ skies, seed, players, settings: { sky } }: Source, round: number): [ConstellationId, Skies, Seed] {
  const { bags, next, last, clouds } = skies
  if (next.length > 0) return [next[0], { ...skies, next: next.slice(1), last: next[0], clouds: next[0] === CLOUDY ? clouds + 1 : 0 }, seed]
  let chance: number
  ;[chance, seed] = random(seed)
  chance *= 100
  // Until the rare ones have their rules, all rounds are basic ones.
  const kinds = sky.kinds.filter((tier) => BY_TIER[tier].length > 0)
  const odds = oddsIn({ ...sky, kinds: kinds.length > 0 ? kinds : ['basic'] }, round)
  // Rounding can leave a last bit over. Then it is the last kind that can come at all.
  const tier = TIERS.find((_, i) => (chance -= odds[i]) < 0) ?? TIERS.findLast((_, i) => odds[i] > 0)!
  if (tier === 'basic') {
    const share = cloudyShare(sky)
    const isOften = share > OFTEN.from
    ;[chance, seed] = random(seed)
    // It hardly ever comes twice in a row, so its chance is a little higher when it can come: all in all, this is its share.
    if (clouds < (isOften ? OFTEN.inARow : 1) && chance < (isOften ? OFTEN.chance : share / (1 - share))) return [CLOUDY, { ...skies, last: CLOUDY, clouds: clouds + 1 }, seed]
  }
  let bag = bags[tier] ?? []
  if (bag.length === 0) {
    const all = BY_TIER[tier].filter((id) => id !== CLOUDY)
    // Whoever won a round has kept its Constellation, so those come back last.
    const won = players.flatMap(({ constellations }) => constellations)
    const free = all.filter((id) => !won.includes(id))
    ;[bag, seed] = shuffle(free.length > 1 ? free : all, seed)
    if (bag[0] === last) bag = [...bag.slice(1), bag[0]]
  }
  return [bag[0], { ...skies, bags: { ...bags, [tier]: bag.slice(1) }, last: bag[0], clouds: 0 }, seed]
}

/** Puts one that did not come after all at the bottom of its bag. */
export function putBack(skies: Skies, id: ConstellationId): Skies {
  if (id === CLOUDY) return skies
  const tier = tierOf(id)
  const bag = skies.bags[tier]
  return !bag || bag.includes(id) ? skies : { ...skies, bags: { ...skies.bags, [tier]: [...bag, id] } }
}

/** The next few Constellations, all different, and different from the one of this round. */
export function lookAhead(state: TarokerState, count: number): [ConstellationId[], TarokerState] {
  const seen: ConstellationId[] = []
  const twice: ConstellationId[] = []
  // There is always enough to find, but not always at once.
  for (let tries = 0; seen.length < count && tries < 200; tries++) {
    const [id, skies, seed] = drawSky(state, state.round)
    state = { ...state, skies, seed }
    if (id === state.constellation || seen.includes(id)) twice.push(id)
    else seen.push(id)
  }
  return [seen, { ...state, skies: twice.reduce(putBack, state.skies) }]
}
