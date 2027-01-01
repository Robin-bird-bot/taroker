import type { WarItemText } from '../../data'
import type { Rank } from '../../engine/cards'
import { strength } from './cards'
import { goodsOf, itemText, ranksIn } from './goods'
import type { Delta, Owner, Subject } from './numbers'

/*
 * What War items add to the numbers of a card: the Battlefield it lies on, orbs, and the banners of its owner. Only
 * numbers.ts asks. Everything they add is read from src/data/warot-war-items.json.
 */

type Named = [id: string, delta: Delta]
const HIGHEST = strength('K')

/** Battlefields that change a card on them for as long as it is there. What they do from turn to turn is in weather.ts. */
const FIELDS: Record<string, { first?: true; numbers: (card: Subject, field: WarItemText) => Delta | null }> = {
  /** A 2 is as strong as a King, and a King as weak as a 2. It comes before anything else, and an Ace stays what it is. */
  magical: { first: true, numbers: ({ rank }) => (rank === 'A' ? null : [HIGHEST + 2 - 2 * strength(rank), HIGHEST + 2 - 2 * strength(rank)]) },
}
const plainField = (_: Subject, { attack = 0, defense = 0 }: WarItemText): Delta => [attack, defense]
/** The ones that always take or give something. The numbers of the others are for what happens from turn to turn. */
const ALWAYS = ['grassy', 'smoky']

export function fieldNumbers(ground: string | undefined, when: 'first' | 'later', card: Subject): Delta | null {
  if (!ground) return null
  const field = FIELDS[ground] ?? (ALWAYS.includes(ground) ? { numbers: plainField } : null)
  return field && (field.first ? 'first' : 'later') === when ? field.numbers(card, itemText(ground)) : null
}

type HasPlans = Pick<Owner, 'plans'>
/** Every orb for one rank works for both sides, whoever played it. Two of the same kind for the same rank add up. */
const orbsFor = (players: readonly HasPlans[], rank: Rank) => players.flatMap(({ plans = [] }) => plans.filter((plan) => plan.rank === rank))
export const orbNumbers = (players: readonly HasPlans[], rank: Rank): Named[] =>
  orbsFor(players, rank).flatMap(({ id }): Named[] => {
    const { strength: added } = itemText(id)
    return added ? [[id, [added, added]]] : []
  })
/** The orb that leaves every card of this rank with nothing, if there is one. */
export const isZero = (players: readonly HasPlans[], rank: Rank) => orbsFor(players, rank).find(({ id }) => id === 'corruption')?.id ?? null

/** Banners help only their own side: one suit, some ranks, one lane, or the first attack of a round. */
export const bannerNumbers = ({ held: { card }, rank, lane, owner }: Subject): Named[] =>
  goodsOf(owner).banners.flatMap(({ id }): Named[] => {
    const { suit, ranks, lane: place, strength: added = 0, firstAttack } = itemText(id)
    if (firstAttack) return lane !== null && !owner.struck ? [[id, [firstAttack, 0]]] : []
    const isFor = suit ? 'suit' in card && card.suit === suit : ranks ? ranksIn(ranks).includes(rank) : place !== undefined ? place === lane : false
    return isFor ? [[id, [added, added]]] : []
  })
/** What a first attack from somewhere else than a lane gains: from the hand, or from the discard pile. */
export const firstAttack = (owner: Owner): Named[] =>
  owner.struck ? [] : goodsOf(owner).banners.flatMap(({ id }): Named[] => (itemText(id).firstAttack ? [[id, [itemText(id).firstAttack!, 0]]] : []))
