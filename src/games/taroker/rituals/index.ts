import { RITUALS as TEXTS, type RitualType } from '../../../data'
import type { TableCard } from '../cards'
import { MOST_COPIES } from '../../../engine/copies'
import { ritualCopy, ritualOf, type Active, type RitualId, type Work } from '../state'
import { bounties } from './bounties'
import type { Copy, RitualEffect } from './effect'
import { potions } from './potions'
import { relics } from './relics'
import { sigils } from './sigils'
import { specialties } from './specialties'
import { tomes } from './tomes'

const everyEffect = (of: Copy) => [potions, tomes, relics, bounties, sigils, specialties].map((list) => list(of))
/** Everything each Ritual does, by its number, and the same for every further copy of it. Only this file may import the six lists. */
export const RITUALS: Record<RitualId, RitualEffect> = Object.assign({}, ...Array.from({ length: MOST_COPIES }, (_, i) => everyEffect((id) => ritualCopy(id, i + 1))).flat())

export const RITUAL_IDS: RitualId[] = TEXTS.map(({ id }) => id)
const TYPES = new Map(TEXTS.map(({ id, type }) => [id, type]))
export const typeOf = (id: RitualId): RitualType => TYPES.get(ritualOf(id))!

const everyWork = (active: readonly Active[]): Work[] =>
  active.flatMap((each) => [each, ...(each.copies ? [{ id: each.copies }] : []), ...(each.with ? everyWork([each.with]) : [])])
/** Everything that is working for a player: what they have in play, what is attached to it and what it copies. */
export const worksOf = (active: readonly Active[]): Work[] => everyWork(active.filter(({ waits }) => !waits))
/** The Potions that the others have in play, also those that have not started yet. */
export const potionsOfOthers = (players: readonly { active: Active[] }[], seat: number): RitualId[] => [
  ...new Set(players.flatMap(({ active }, other) => (other === seat ? [] : everyWork(active).map(({ id }) => ritualOf(id)).filter((id) => typeOf(id) === 'potion')))),
]
/** The ones of those that have a certain part, such as `reading`. */
export const having = (works: readonly Work[], part: keyof RitualEffect) => works.filter(({ id }) => RITUALS[id][part] !== undefined)
/** Adds up a number over everything that is working. */
export const sumOf = (works: readonly Work[], part: 'holds' | 'extraRituals' | 'extraTarots' | 'showsNext') =>
  works.reduce((sum, { id }) => sum + (RITUALS[id][part] ?? 0), 0)

/** Whether something keeps this card of theirs from losing value. */
export const isSafe = (card: TableCard, works: readonly Work[]) => having(works, 'protects').some((work) => RITUALS[work.id].protects!(card, work))

/** Every Ritual a player has in play, with what is attached to it, each once. */
export const partsOf = (active: Active): RitualId[] => [active.id, ...(active.with ? partsOf(active.with) : []), ...wrapsOf(active)]
export const LINEN_WRAPS: RitualId = 71
/** The Linen Wraps around a Relic, if there are any. */
export const wrapsOf = ({ wrapped }: Pick<Active, 'wrapped'>): RitualId[] => (wrapped === undefined ? [] : [wrapped === true ? LINEN_WRAPS : wrapped])
/** Whether the same one is there already, and a second would change nothing. */
export const isOneTooMany = (id: RitualId, there: readonly RitualId[]) => RITUALS[id].once === true && there.some((other) => ritualOf(other) === ritualOf(id))
