import type { Rank, Suit } from '../../../engine/cards'
import { isFace, isNumber, type CardFacts } from '../cards'
import type { HandId } from '../hands'
import type { ConstellationEffect } from './effect'

/** These ranks, this suit or these kinds of hand gain or lose points. */
export const ranks = (points: number, ...list: Rank[]) => ({ add: ({ rank }: CardFacts) => (rank && list.includes(rank) ? points : 0) })
export const suits = (points: Partial<Record<Suit, number>>) => ({ add: ({ suit }: CardFacts) => (suit && points[suit]) || 0 })
export const hands = (points: number, ...list: HandId[]) => ({ hand: (hand: HandId) => (list.includes(hand) ? points : 0) })
/** These ranks are worth this much. */
export const worth = (points: number, ...list: Rank[]) => ({ worth: ({ rank }: CardFacts) => (rank && list.includes(rank) ? points : undefined) })

/** The 25 basic ones, and Cloudy Sky, which comes most often and does nothing. */
export const BASIC = {
  'ursa-major': ranks(-2, '2', '3', '4', '5', '6', '7'),
  'ursa-minor': ranks(-5, 'J', 'Q', 'K'),
  orion: ranks(6, 'J', 'A'),
  'canis-major': hands(4, 'flush', 'straight-flush', 'royal-flush'),
  centaurus: { extraPlays: 1 },
  lyra: { extraCards: 2 },
  bootes: { extraTarots: 1 },
  cassiopeia: worth(20, 'Q'),
  andromeda: { worth: (card, hand) => (isFace(card) && !hand.some(isNumber) ? 0 : undefined) },
  pegasus: worth(15, 'A'),
  crux: { noTarots: true },
  hydrus: hands(10, 'straight', 'straight-flush', 'royal-flush'),
  monoceros: hands(20, 'high-card'),
  aries: suits({ pentagrams: -4 }),
  pisces: hands(10, 'pair', 'two-pair'),
  aquarius: ranks(5, '2', '3', '4'),
  capricornus: suits({ cups: 4 }),
  sagittarius: suits({ swords: 4 }),
  scorpius: suits({ wands: 4 }),
  virgo: suits({ pentagrams: 4 }),
  libra: suits({ wands: -4 }),
  leo: ranks(10, 'K'),
  cancer: suits({ cups: -4 }),
  gemini: suits({ swords: -4 }),
  taurus: { lastHand: 2 },
  'cloudy-sky': {},
} satisfies Record<string, ConstellationEffect>
