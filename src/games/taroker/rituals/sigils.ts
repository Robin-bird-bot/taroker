import { isJoker, SUITS, type Suit } from '../../../engine/cards'
import { random } from '../../../engine/random'
import { cure } from '../burdens/stacks'
import { isFace, keyOf } from '../cards'
import { activeOf, banish, changeActive, drawRituals, dropCards, payTarots, refill, takeIn, throwOut, top } from '../drawing'
import { noteRitual, withPlayer, type RitualId } from '../state'
import type { Theme } from '../themes'
import { typeOf } from '.'
import { ask, asksRanks, setRanks } from './asking'
import type { RitualEffect } from './effect'
import { offerings, swap, thefts, throwOff } from './onTheTable'

/** Tome of Rituals cannot be attached: it is swapped for something else. */
const TOME_OF_RITUALS = 236
/** How often a card of the chosen suit turns into the other one. */
const SHIFT_CHANCE = 0.15

/** Takes one Burden away and keeps it away. */
const guard = (ritual: RitualId, theme: Theme): RitualEffect => ({ aboutBurdens: true, blocks: theme, enters: (state, seat) => cure(state, seat, ritual, [theme]) })

export const SIGILS: Record<number, RitualEffect> = {
  /* Burnguard */ 39: guard(39, 'fiery'),
  /* Blindguard */ 40: guard(40, 'celestial'),
  /* Corruption */ 41: guard(41, 'corrupted'),
  /* Sickness */ 42: guard(42, 'plagued'),
  /* Hexlessness */ 43: guard(43, 'hexed'),
  /* Swiftmend */ 47: { aboutBurdens: true, mends: true },
  /* Eternatome */ 48: { notOffered: true, attaches: (id) => typeOf(id) === 'tome' && id !== TOME_OF_RITUALS },
  /* Permapotion */ 49: { notOffered: true, attaches: (id) => typeOf(id) === 'potion' },
  /* Rituals */ 50: {
    extraRituals: 1,
    enters: (state, seat, isAgain) => (isAgain ? state : noteRitual(drawRituals(state, seat, 1), seat, 50, 'gave')),
  },
  /* Tarots */ 51: { extraTarots: 1, enters: (state, seat, isAgain) => (isAgain ? state : payTarots(state, seat, 51)) },
  /* Royalstart */ 52: {
    enters: (state, seat, isAgain) => (isAgain ? state : SIGILS[52].firstHand!(state, seat)),
    firstHand(state, seat) {
      const { hand } = state.players[seat]
      if (hand.length === 0 || hand.some((card) => !isJoker(card) && isFace(card))) return state
      return refill(noteRitual(dropCards(state, seat, hand.map(keyOf)), seat, 52, 'gave', { cards: hand.length }), seat)
    },
  },
  /* Jokerstart */ 53: { tops: isJoker, enters: (state, seat, isAgain) => (isAgain ? state : top(state, seat)) },
  /* Decksight */ 54: { showsNext: 2 },
  /* Thieves */ 55: {
    options: thefts,
    use(state, seat, { cards: [key], on }) {
      const [next, took, put] = swap(state, seat, key, { ...on!, card: on!.card! })
      return takeIn(noteRitual(next, seat, 55, 'power', { on, took, put }), seat, [took])
    },
  },
  /* Sacrifice */ 56: {
    options: offerings,
    use(state, seat, { cards, on }) {
      const { tarot } = state.players[on!.seat].played[on!.hand].tarots[on!.tarot!]
      const next = noteRitual(throwOff(state, on!, (_, i) => i === on!.tarot), seat, 56, 'power', { cards: 1, on, tarot })
      return throwOut(next, seat, cards, false)
    },
  },
  /* Antisuit */ 57: {
    enters: (state, seat, isAgain) => (isAgain ? state : ask(state, seat, 57, 'suits', SUITS.filter((suit) => !state.players[seat].gone.suits.includes(suit)))),
    chosen(state, { seat }, picks) {
      const [suit] = picks as Suit[]
      const chose = noteRitual(changeActive(state, seat, 57, () => ({ suits: [suit] })), seat, 57, 'chose', { suits: [suit] })
      return banish(withPlayer(chose, seat, ({ gone }) => ({ gone: { ...gone, suits: [...gone.suits, suit] } })), seat, (card) => card.suit === suit)
    },
  },
  /* Antirank */ 58: {
    ...asksRanks(58, 3),
    chosen(state, { seat }, picks) {
      const chose = setRanks(state, seat, 58, picks)
      const { ranks = [] } = activeOf(chose, seat, 58)!
      return banish(withPlayer(chose, seat, ({ gone }) => ({ gone: { ...gone, ranks: [...gone.ranks, ...ranks] } })), seat, ({ rank }) => ranks.includes(rank))
    },
  },
  /* Shifting */ 217: {
    enters: (state, seat, isAgain) => (isAgain ? state : ask(state, seat, 217, 'suits', [...SUITS], [2, 2])),
    chosen(state, { seat }, picks) {
      const suits = picks as Suit[]
      return noteRitual(changeActive(state, seat, 217, () => ({ suits })), seat, 217, 'chose', { suits })
    },
    turns(card, _, { suits = [] }, seed) {
      if (card.suit !== suits[0]) return [card, seed]
      const [luck, next] = random(seed)
      return [luck < SHIFT_CHANCE ? { suit: suits[1], rank: card.rank } : card, next]
    },
  },
  /* Size */ 218: { reading: { six: true } },
  /* Cycles */ 219: { reading: { wraps: true } },
  /* Hands */ 220: { holds: 1, enters: refill },
  /* War */ 223: { reverses: true },
}
