import type { Rank, Suit } from '../../engine/cards'
import { isFace, isNumber, type CardFacts } from './cards'
import type { HandId } from './hands'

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

const ranks = (points: number, ...list: Rank[]) => ({ add: ({ rank }: CardFacts) => (rank && list.includes(rank) ? points : 0) })
const suit = (points: number, wanted: Suit) => ({ add: (card: CardFacts) => (card.suit === wanted ? points : 0) })
const hands = (points: number, ...list: HandId[]) => ({ hand: (hand: HandId) => (list.includes(hand) ? points : 0) })

export const CONSTELLATIONS = {
  'ursa-major': ranks(-2, '2', '3', '4', '5', '6', '7'),
  'ursa-minor': ranks(-5, 'J', 'Q', 'K'),
  orion: ranks(6, 'J', 'A'),
  'canis-major': hands(4, 'flush', 'straight-flush', 'royal-flush'),
  centaurus: { extraPlays: 1 },
  lyra: { extraCards: 2 },
  bootes: { extraTarots: 1 },
  cassiopeia: { worth: ({ rank }) => (rank === 'Q' ? 20 : undefined) },
  andromeda: { worth: (card, hand) => (isFace(card) && !hand.some(isNumber) ? 0 : undefined) },
  pegasus: { worth: ({ rank }) => (rank === 'A' ? 15 : undefined) },
  crux: { noTarots: true },
  hydrus: hands(10, 'straight', 'straight-flush', 'royal-flush'),
  monoceros: hands(20, 'high-card'),
  aries: suit(-4, 'pentagrams'),
  pisces: hands(10, 'pair', 'two-pair'),
  aquarius: ranks(5, '2', '3', '4'),
  capricornus: suit(4, 'cups'),
  sagittarius: suit(4, 'swords'),
  scorpius: suit(4, 'wands'),
  virgo: suit(4, 'pentagrams'),
  libra: suit(-4, 'wands'),
  leo: ranks(10, 'K'),
  cancer: suit(-4, 'cups'),
  gemini: suit(-4, 'swords'),
  taurus: { lastHand: 2 },
} satisfies Record<string, ConstellationEffect>

export type ConstellationId = keyof typeof CONSTELLATIONS
export const CONSTELLATION_IDS = Object.keys(CONSTELLATIONS) as ConstellationId[]
export const constellation = (id: ConstellationId): ConstellationEffect => CONSTELLATIONS[id]
