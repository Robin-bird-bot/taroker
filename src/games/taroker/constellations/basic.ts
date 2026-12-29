import type { Rank, Suit } from '../../../engine/cards'
import { isFace, isNumber, type CardFacts } from '../cards'
import type { HandId } from '../hands'
import type { ConstellationEffect } from './effect'

const ranks = (points: number, ...list: Rank[]) => ({ add: ({ rank }: CardFacts) => (rank && list.includes(rank) ? points : 0) })
const suit = (points: number, wanted: Suit) => ({ add: (card: CardFacts) => (card.suit === wanted ? points : 0) })
const hands = (points: number, ...list: HandId[]) => ({ hand: (hand: HandId) => (list.includes(hand) ? points : 0) })

/** The 25 basic ones, and the Cloudy Sky, which comes most often. */
export const BASIC = {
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
  'cloudy-sky': {},
} satisfies Record<string, ConstellationEffect>
