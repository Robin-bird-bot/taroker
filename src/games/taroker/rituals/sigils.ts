import { isJoker, SUITS, type Suit } from '../../../engine/cards'
import { random } from '../../../engine/random'
import { cure } from '../burdens/stacks'
import { isFace, keyOf } from '../cards'
import { activeOf, banish, changeActive, drawRituals, dropCards, payTarots, refill, takeIn, throwOut, top } from '../drawing'
import { noteRitual, ritualOf, withPlayer, type RitualId } from '../state'
import type { Theme } from '../themes'
import { RITUALS, typeOf } from '.'
import { ask, asksRanks, setRanks } from './asking'
import type { Copy, RitualEffect } from './effect'
import { offerings, swap, thefts, throwOff } from './onTheTable'

/** Tome of Rituals cannot be attached: it is swapped for something else. */
const TOME_OF_RITUALS = 236
/** How often a card of the chosen suit turns into the other one. */
const SHIFT_CHANCE = 0.15

/** Takes one Burden away and keeps it away. */
const guard = (ritual: RitualId, theme: Theme): RitualEffect => ({ once: true, aboutBurdens: true, blocks: theme, enters: (state, seat) => cure(state, seat, ritual, [theme]) })

export const sigils = (of: Copy): Record<number, RitualEffect> => ({
  /* Burnguard */ [of(39)]: guard(of(39), 'fiery'),
  /* Blindguard */ [of(40)]: guard(of(40), 'celestial'),
  /* Corruption */ [of(41)]: guard(of(41), 'corrupted'),
  /* Sickness */ [of(42)]: guard(of(42), 'plagued'),
  /* Hexlessness */ [of(43)]: guard(of(43), 'hexed'),
  /* Swiftmend */ [of(47)]: { once: true, aboutBurdens: true, mends: true },
  /* Eternatome */ [of(48)]: { notOffered: true, attaches: (id) => typeOf(id) === 'tome' && ritualOf(id) !== TOME_OF_RITUALS },
  /* Permapotion */ [of(49)]: { notOffered: true, attaches: (id) => typeOf(id) === 'potion' },
  /* Rituals */ [of(50)]: {
    extraRituals: 1,
    enters: (state, seat, isAgain) => (isAgain ? state : noteRitual(drawRituals(state, seat, 1), seat, of(50), 'gave')),
  },
  /* Tarots */ [of(51)]: { extraTarots: 1, enters: (state, seat, isAgain) => (isAgain ? state : payTarots(state, seat, of(51))) },
  /* Royalstart */ [of(52)]: {
    once: true,
    enters: (state, seat, isAgain) => (isAgain ? state : RITUALS[of(52)].firstHand!(state, seat)),
    firstHand(state, seat) {
      const { hand } = state.players[seat]
      if (hand.length === 0 || hand.some((card) => !isJoker(card) && isFace(card))) return state
      return refill(noteRitual(dropCards(state, seat, hand.map(keyOf)), seat, of(52), 'gave', { cards: hand.length }), seat)
    },
  },
  /* Jokerstart */ [of(53)]: { once: true, tops: isJoker, enters: (state, seat, isAgain) => (isAgain ? state : top(state, seat)) },
  /* Decksight */ [of(54)]: { showsNext: 2 },
  /* Thieves */ [of(55)]: {
    once: true,
    options: thefts,
    use(state, seat, { cards: [key], on }) {
      const [next, took, put] = swap(state, seat, key, { ...on!, card: on!.card! })
      return takeIn(noteRitual(next, seat, of(55), 'power', { on, took, put }), seat, [took])
    },
  },
  /* Sacrifice */ [of(56)]: {
    once: true,
    options: offerings,
    use(state, seat, { cards, on }) {
      const { tarot } = state.players[on!.seat].played[on!.hand].tarots[on!.tarot!]
      const next = noteRitual(throwOff(state, on!, (_, i) => i === on!.tarot), seat, of(56), 'power', { cards: 1, on, tarot })
      return throwOut(next, seat, cards, false)
    },
  },
  /* Antisuit */ [of(57)]: {
    enters: (state, seat, isAgain) => (isAgain ? state : ask(state, seat, of(57), 'suits', SUITS.filter((suit) => !state.players[seat].gone.suits.includes(suit)))),
    chosen(state, { seat }, picks) {
      const [suit] = picks as Suit[]
      const chose = noteRitual(changeActive(state, seat, of(57), () => ({ suits: [suit] })), seat, of(57), 'chose', { suits: [suit] })
      return banish(withPlayer(chose, seat, ({ gone }) => ({ gone: { ...gone, suits: [...gone.suits, suit] } })), seat, (card) => card.suit === suit)
    },
  },
  /* Antirank */ [of(58)]: {
    ...asksRanks(of(58), 3),
    chosen(state, { seat }, picks) {
      const chose = setRanks(state, seat, of(58), picks)
      const { ranks = [] } = activeOf(chose, seat, of(58))!
      return banish(withPlayer(chose, seat, ({ gone }) => ({ gone: { ...gone, ranks: [...gone.ranks, ...ranks] } })), seat, ({ rank }) => ranks.includes(rank))
    },
  },
  /* Shifting */ [of(217)]: {
    enters: (state, seat, isAgain) => (isAgain ? state : ask(state, seat, of(217), 'suits', [...SUITS], [2, 2])),
    chosen(state, { seat }, picks) {
      const suits = picks as Suit[]
      return noteRitual(changeActive(state, seat, of(217), () => ({ suits })), seat, of(217), 'chose', { suits })
    },
    turns(card, _, { suits = [] }, seed) {
      if (card.suit !== suits[0]) return [card, seed]
      const [luck, next] = random(seed)
      return [luck < SHIFT_CHANCE ? { suit: suits[1], rank: card.rank } : card, next]
    },
  },
  /* Size */ [of(218)]: { once: true, reading: { six: true } },
  /* Cycles */ [of(219)]: { once: true, reading: { wraps: true } },
  /* Hands */ [of(220)]: { holds: 1, enters: refill },
  /* War */ [of(223)]: { once: true, reverses: true },
})
