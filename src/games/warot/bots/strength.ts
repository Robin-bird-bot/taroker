import { WAROT_ECONOMY } from '../../../data'
import measured from '../../../data/warot-measured.json'
import { itemText, spellText } from '../goods'

/*
 * What computer players know from experience: how much each Tarot, perk, spell, War item and card adds to the chance to win
 * the game. It was measured in thousands of their own games (`npm run train`) and is kept in src/data/warot-measured.json, in
 * points of a hundred. Of something that is not in there they think as much as its `botValue` or its stars say, in gems.
 */

type Kind = 'tarot' | 'perk' | 'spell' | 'item' | 'card'
const WORTH = measured.worth as Record<string, number | undefined>
const { card, perk, tarot, spellByStars } = WAROT_ECONOMY.botValues

/** So many gems help as much as one point of a hundred. */
const PER_POINT = measured.gems > 0 ? 100 / measured.gems : 20
/** Even something that is never any use can surprise somebody. */
const LEAST = 4

const USUAL: Record<Exclude<Kind, 'card'>, (id: string) => number> = {
  tarot: () => tarot,
  perk: () => perk,
  spell: (id) => spellByStars[String(spellText(id).stars) as keyof typeof spellByStars] ?? spellByStars[1],
  item: (id) => itemText(id).botValue,
}
/** What owning it is worth, in gems. `knows`: from 0, only what anybody would guess, to 1, everything that was measured. */
export function valueOf(kind: Exclude<Kind, 'card'>, id: string, knows = 1): number {
  const points = WORTH[`${kind} ${id}`]
  const usual = USUAL[kind](id)
  return points === undefined ? usual : (1 - knows) * usual + knows * Math.max(LEAST, points * PER_POINT)
}
/** What one more card is worth to somebody who has so many, in gems, and how much more or less it is for a card of some rank. */
export const cardWorth = (mine: number, knows = 1) => (measured.cards[0] > 0 ? (1 - knows) * card + knows * (measured.cards[0] * Math.log(1 + 1 / Math.max(1, mine)) + measured.cards[1]) * PER_POINT : card)
export const rankWorth = (rank: string) => (WORTH[`card ${rank}`] ?? 0) * PER_POINT
const PACKS = measured.packs as Record<string, number | undefined>
/** How much of what seems to be in a pack is really worth something: many low cards at once make a deck worse, for example. */
export const packShare = (id: string, knows = 1): number => 1 + knows * ((PACKS[id] ?? 1) - 1)
const IN_A_ROUND = measured.round as Record<string, number | undefined>
/** What a Tarot does in a single round, from 0 to 1. Some are worth a lot in a whole game and nothing in the round itself. */
export const tarotInARound = (id: string): number => Math.max(0, IN_A_ROUND[`tarot ${id}`] ?? 0) / 100
/** How much more likely somebody is to win the game by using it once, from 0 to 1. */
export const itemStrength = (id: string): number => Math.max(0, valueOf('item', id) / PER_POINT / 100)
