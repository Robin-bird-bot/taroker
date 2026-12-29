import { RITUALS as TEXTS, type RitualType } from '../../../data'
import type { TableCard } from '../cards'
import type { Active, RitualId, Work } from '../state'
import { BOUNTIES } from './bounties'
import type { RitualEffect } from './effect'
import { POTIONS } from './potions'
import { RELICS } from './relics'
import { SIGILS } from './sigils'
import { SPECIALTIES } from './specialties'
import { TOMES } from './tomes'

/** Everything each Ritual does, by its number. Only this file may import the six lists. */
export const RITUALS: Record<RitualId, RitualEffect> = { ...POTIONS, ...TOMES, ...RELICS, ...BOUNTIES, ...SIGILS, ...SPECIALTIES }

export const RITUAL_IDS: RitualId[] = TEXTS.map(({ id }) => id)
const TYPES = new Map(TEXTS.map(({ id, type }) => [id, type]))
export const typeOf = (id: RitualId): RitualType => TYPES.get(id)!

const everyWork = (active: readonly Active[]): Work[] =>
  active.flatMap((each) => [each, ...(each.copies ? [{ id: each.copies }] : []), ...(each.with ? everyWork([each.with]) : [])])
/** Everything that is working for a player: what they have in play, what is attached to it and what it copies. */
export const worksOf = (active: readonly Active[]): Work[] => everyWork(active.filter(({ waits }) => !waits))
/** The Potions that the others have in play, also those that have not started yet. */
export const potionsOfOthers = (players: readonly { active: Active[] }[], seat: number): RitualId[] => [
  ...new Set(players.flatMap(({ active }, other) => (other === seat ? [] : everyWork(active).map(({ id }) => id).filter((id) => typeOf(id) === 'potion')))),
]
/** The ones of those that have a certain part, such as `reading`. */
export const having = (works: readonly Work[], part: keyof RitualEffect) => works.filter(({ id }) => RITUALS[id][part] !== undefined)
/** Adds up a number over everything that is working. */
export const sumOf = (works: readonly Work[], part: 'holds' | 'extraRituals' | 'extraTarots' | 'showsNext') =>
  works.reduce((sum, { id }) => sum + (RITUALS[id][part] ?? 0), 0)

/** Whether something keeps this card of theirs from losing value. */
export const isSafe = (card: TableCard, works: readonly Work[]) => having(works, 'protects').some((work) => RITUALS[work.id].protects!(card, work))

/** Every Ritual a player has in play, with what is attached to it, each once. */
export const partsOf = (active: Active): RitualId[] => [active.id, ...(active.with ? partsOf(active.with) : []), ...(active.wrapped ? [LINEN_WRAPS] : [])]
export const LINEN_WRAPS: RitualId = 71
