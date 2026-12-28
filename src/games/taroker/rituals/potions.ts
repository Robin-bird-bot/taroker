import { isJoker, type Suit } from '../../../engine/cards'
import { isFace, isNumber, type CardFacts, type TableCard } from '../cards'
import type { HandId } from '../hands'
import { gain } from '../drawing'
import type { RitualEffect } from './effect'

const suits = (points: number, ...list: Suit[]): RitualEffect => ({ card: (card) => (!isJoker(card) && list.includes(card.suit) ? points : 0) })
const cards = (points: number, fits: (card: TableCard) => boolean): RitualEffect => ({ card: (card) => (fits(card) ? points : 0) })
const hands = (points: number, ...list: HandId[]): RitualEffect => ({ hand: ({ hand }) => (list.includes(hand) ? points : 0) })
const isReal = (test: (card: CardFacts) => boolean) => (card: TableCard) => !isJoker(card) && test(card)

/** Magic, the Phoenix and Ice give points to the player. The others change hands. */
export const POTIONS: Record<number, RitualEffect> = {
  /* Heartiness */ 85: suits(3, 'pentagrams'),
  /* Crystalbrew */ 86: suits(3, 'wands'),
  /* Spade Ale */ 87: suits(3, 'swords'),
  /* Club Soda */ 88: suits(3, 'cups'),
  /* Royal Reserve */ 89: cards(3, isReal(isFace)),
  /* Counta-Cola */ 90: cards(3, isReal(isNumber)),
  /* Pairs */ 91: hands(3, 'pair', 'two-pair'),
  /* Straights */ 92: hands(3, 'straight', 'straight-flush', 'royal-flush'),
  /* Chains */ 93: { hand: ({ size }) => (size <= 3 ? 3 : 0) },
  /* Reflection */ 94: { hand: ({ repeats }) => (repeats ? 10 : 0) },
  /* Flushes */ 95: hands(4, 'flush', 'straight-flush', 'royal-flush'),
  /* Growth */ 96: { hand: ({ size }) => (size >= 4 ? 4 : 0) },
  /* Magic */ 206: { tarotPlayed: (state, seat, { by }) => (by === seat ? gain(state, seat, 206, 2) : state) },
  /* Funk */ 207: cards(4, (card) => isJoker(card) || card.rank === 'A'),
  /* Crystal */ 208: suits(1, 'wands', 'pentagrams'),
  /* Light */ 209: suits(1, 'swords', 'cups'),
  /* Fire */ 210: { hand: ({ follows }) => (follows ? 4 : 0) },
  /* the Phoenix */ 211: { discarded: (state, seat, thrown) => gain(state, seat, 211, thrown.length) },
  /* Ice */ 212: { turnEnds: (state, seat) => (state.players[seat].hand.length >= 5 ? gain(state, seat, 212, 2) : state) },
  /* Poison */ 213: { card: (_, loses) => (loses ? 1 : 0) },
}
