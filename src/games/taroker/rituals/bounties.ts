import { isJoker } from '../../../engine/cards'
import type { TableCard } from '../cards'
import { isFace, isNumber, keyOf } from '../cards'
import { payTarots, throwOut } from '../drawing'
import { rankPoints, type HandId } from '../hands'
import { noteRitual, type RitualId } from '../state'
import type { RitualEffect } from './effect'

/** A Tarot whenever anyone plays one of these hands. */
const forHands = (ritual: RitualId, ...hands: HandId[]): RitualEffect => ({
  handPlayed: (state, seat, { hand }) => (hands.includes(hand) ? payTarots(state, seat, ritual) : state),
})
const kingsIn = (cards: TableCard[]) => cards.filter((card) => !isJoker(card) && card.rank === 'K').length

export const BOUNTIES: Record<number, RitualEffect> = {
  /* Kings */ 97: {
    // Once a turn, when the second King comes down.
    handPlayed: (state, seat, { cards, kings }) => (kings < 2 && kings + kingsIn(cards) >= 2 ? payTarots(state, seat, 97) : state),
  },
  /* Jokers */ 98: { handPlayed: (state, seat, { cards }) => payTarots(state, seat, 98, cards.filter(isJoker).length) },
  /* Straights */ 99: forHands(99, 'straight', 'straight-flush', 'royal-flush'),
  /* Flushes */ 100: forHands(100, 'flush', 'straight-flush', 'royal-flush'),
  /* Highcard */ 101: { handPlayed: (state, seat, { by, hand }) => (by === seat && hand === 'high-card' ? payTarots(state, seat, 101) : state) },
  /* Healing */ 102: { aboutBurdens: true, burdensEnded: (state, seat, count) => payTarots(state, seat, 102, count) },
  /* Tarots */ 103: { tarotPlayed: (state, seat, { nth }) => (nth === 2 ? payTarots(state, seat, 103) : state) },
  /* Vengeance */ 104: { tarotPlayed: (state, seat, { by, on }) => (on === seat && by !== seat ? payTarots(state, seat, 104) : state) },
  /* Royalty */ 105: {
    options(view) {
      if (view.tarotsToDraw === 0) return []
      const faces = view.hand.filter((card) => !isJoker(card) && isFace(card)).map(keyOf)
      return faces.flatMap((first, i) => faces.slice(i + 1).map((second) => ({ cards: [first, second] })))
    },
    use: (state, seat, { cards }) => payTarots(throwOut(noteRitual(state, seat, 105, 'power', { cards: 2 }), seat, cards, false), seat, 105),
  },
  /* Commons */ 106: {
    discarded(state, seat, cards, isTurn) {
      const worth = cards.reduce((sum, card) => sum + (!isJoker(card) && isNumber(card) ? rankPoints(card.rank) : 0), 0)
      return isTurn && worth >= 20 ? payTarots(state, seat, 106) : state
    },
  },
  /* Defeat */ 107: { roundEnds: (state, _, lowest) => lowest.reduce((next, loser) => payTarots(next, loser, 107, 3), state) },
}
