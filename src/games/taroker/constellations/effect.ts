import type { CardFacts } from '../cards'
import type { HandId } from '../hands'

/** What a Constellation does while its round lasts. Each uses only the parts it needs. */
export interface ConstellationEffect {
  /** What a card is worth instead of its own value. Undefined leaves it alone. */
  worth?: (card: CardFacts, hand: CardFacts[]) => number | undefined
  /** What a card gains or loses. */
  add?: (card: CardFacts) => number
  /** What a whole hand gains. */
  hand?: (hand: HandId) => number
  /** What each card gains in the last hand a player plays in the round. */
  lastHand?: number
  extraPlays?: number
  extraCards?: number
  /** Tarots everyone draws at the start of the round. */
  extraTarots?: number
  noTarots?: true
}
