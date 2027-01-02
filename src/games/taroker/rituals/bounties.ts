import { isJoker } from '../../../engine/cards'
import type { TableCard } from '../cards'
import { isFace, isNumber, keyOf } from '../cards'
import { payTarots, throwOut } from '../drawing'
import { rankPoints, type HandId } from '../hands'
import { noteRitual, type RitualId } from '../state'
import type { Copy, RitualEffect } from './effect'

/** A Tarot whenever anyone plays one of these hands. */
const forHands = (ritual: RitualId, ...hands: HandId[]): RitualEffect => ({
  handPlayed: (state, seat, { hand }) => (hands.includes(hand) ? payTarots(state, seat, ritual) : state),
})
const kingsIn = (cards: TableCard[]) => cards.filter((card) => !isJoker(card) && card.rank === 'K').length

export const bounties = (of: Copy): Record<number, RitualEffect> => ({
  /* Kings */ [of(97)]: {
    // Once a turn, when the second King comes down.
    handPlayed: (state, seat, { cards, kings }) => (kings < 2 && kings + kingsIn(cards) >= 2 ? payTarots(state, seat, of(97)) : state),
  },
  /* Jokers */ [of(98)]: { handPlayed: (state, seat, { cards }) => payTarots(state, seat, of(98), cards.filter(isJoker).length) },
  /* Straights */ [of(99)]: forHands(of(99), 'straight', 'straight-flush', 'royal-flush'),
  /* Flushes */ [of(100)]: forHands(of(100), 'flush', 'straight-flush', 'royal-flush'),
  /* Highcard */ [of(101)]: { handPlayed: (state, seat, { by, hand }) => (by === seat && hand === 'high-card' ? payTarots(state, seat, of(101)) : state) },
  /* Healing */ [of(102)]: { aboutBurdens: true, burdensEnded: (state, seat, count) => payTarots(state, seat, of(102), count) },
  /* Tarots */ [of(103)]: { tarotPlayed: (state, seat, { nth }) => (nth === 2 ? payTarots(state, seat, of(103)) : state) },
  /* Vengeance */ [of(104)]: { tarotPlayed: (state, seat, { by, on }) => (on === seat && by !== seat ? payTarots(state, seat, of(104)) : state) },
  /* Royalty */ [of(105)]: {
    once: true,
    options(view) {
      if (view.tarotsToDraw === 0) return []
      const faces = view.hand.filter((card) => !isJoker(card) && isFace(card)).map(keyOf)
      return faces.flatMap((first, i) => faces.slice(i + 1).map((second) => ({ cards: [first, second] })))
    },
    use: (state, seat, { cards }) => payTarots(throwOut(noteRitual(state, seat, of(105), 'power', { cards: 2 }), seat, cards, false), seat, of(105)),
  },
  /* Commons */ [of(106)]: {
    discarded(state, seat, cards, isTurn) {
      const worth = cards.reduce((sum, card) => sum + (!isJoker(card) && isNumber(card) ? rankPoints(card.rank) : 0), 0)
      return isTurn && worth >= 20 ? payTarots(state, seat, of(106)) : state
    },
  },
  /* Defeat */ [of(107)]: { roundEnds: (state, _, lowest) => lowest.reduce((next, loser) => payTarots(next, loser, of(107), 3), state) },
})
