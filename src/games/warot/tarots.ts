import { isJoker } from '../../engine/cards'
import { randomBelow, shuffle, type Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { isNumber, mark, type Held, type Marks } from './cards'
import { gain } from './mana'
import type { Delta, Subject } from './numbers'
import { inPlay, note, other, withPlayer, type Color, type Player, type Step, type TarotId, type WarotState } from './state'

/*
 * What each Tarot does by itself. The ones you use are in uses.ts. Adding a Tarot means its id in TAROT_IDS and
 * an entry here. The turn code, the picks, the bots and the table find it from there.
 */

export interface TarotEffect {
  /** What it adds to a card of its owner. */
  numbers?: (card: Subject) => Delta | null
  /** When it counts: the Lovers before the others, the Hermit after them. */
  order?: number
  /** Your attacks gain or lose up to 3. */
  luck?: true
  /** Lanes it adds on the right. */
  lanes?: number
  /** At the start of a round, with your new hand and before any card is put down. */
  roundStarts?: (state: WarotState, seat: Seat) => WarotState
  /** At the start of each of your turns. */
  turnStarts?: (state: WarotState, seat: Seat) => WarotState
  /** An extra mana when one of your cards is killed. */
  deathMana?: true
  /** After an attack of yours that kills, you may shuffle your cards in play. */
  shuffles?: true
  /** How many cards a draw gives, whatever it is that lets you draw. */
  draws?: number
  /** One more slot for spells, and every spell can be used once more. */
  spellSlots?: number
  /** How many more cards there are to choose from at every free pick. */
  choices?: number
  /** What you may do after losing a round, if there is anything to do. */
  lostRound?: (state: WarotState, seat: Seat) => [step: Step, seed: Seed] | null
}

/** So many cards of the discard pile come up for Temperance. */
const TEMPERED = 5
/** Whether this card may be taken back in this step. */
export const comesUp = ({ options }: Extract<Step, { type: 'takeBack' }>, { key }: Held) => options?.includes(key) ?? true

/** Picks a random card in the hand and marks it for the round. Never a Joker, and never one that is marked already. */
const marksOne = (tarot: 'sun' | 'moon', change: Marks) => (state: WarotState, seat: Seat): WarotState => {
  const { hand } = state.players[seat]
  const able = hand.filter(({ card, marks }) => !isJoker(card) && !marks?.glowing && !marks?.hidden)
  if (able.length === 0) return state
  const [pick, seed] = randomBelow(able.length, state.seed)
  const next = withPlayer({ ...state, seed }, seat, { hand: hand.map((held) => (held === able[pick] ? mark(held, change) : held)) })
  return note(next, { type: 'marked', seat, tarot, card: able[pick].card })
}

export const TAROTS: Record<TarotId, TarotEffect> = {
  fool: { luck: true },
  magician: {
    roundStarts: (state, seat) => note(gain(state, seat, 'red', 'blue'), { type: 'mana', seat, tarot: 'magician', colors: ['red', 'blue'] }),
  },
  'high-priestess': {
    turnStarts(state, seat) {
      const [pick, seed] = randomBelow(2, state.seed)
      const color: Color = pick === 0 ? 'red' : 'blue'
      return note(gain({ ...state, seed }, seat, color), { type: 'mana', seat, tarot: 'high-priestess', colors: [color] })
    },
  },
  empress: { numbers: ({ rank }) => (rank === 'Q' ? [2, 2] : rank === 'K' ? [-2, -2] : null) },
  emperor: { numbers: ({ rank }) => (rank === 'K' ? [2, 2] : [-1, -1]) },
  hierophant: { spellSlots: 1 },
  lovers: {
    order: -1,
    numbers({ owner, lane, rank, attack, defense }) {
      const pair = lane !== null && inPlay(owner).filter(({ card }) => !isJoker(card) && card.rank === rank).length > 1
      return pair ? [11 - attack, 11 - defense] : null
    },
  },
  chariot: { shuffles: true },
  strength: { numbers: ({ rank }) => (isNumber(rank) ? [1, 1] : null) },
  hermit: {
    order: 1,
    numbers({ owner, lane, rank, attack, defense }) {
      const gains = (now: number) => Math.max(0, Math.min(5, 11 - now))
      return lane !== null && isNumber(rank) && inPlay(owner).length === 1 ? [gains(attack), gains(defense)] : null
    },
  },
  'wheel-of-fortune': { choices: 1 },
  justice: {},
  'hanged-man': { deathMana: true },
  death: {},
  temperance: {
    lostRound(state, seat) {
      const [cards, seed] = shuffle(state.players[seat].lost, state.seed)
      return cards.length > 0 ? [{ type: 'takeBack', options: cards.slice(0, TEMPERED).map(({ key }) => key) }, seed] : null
    },
  },
  devil: {},
  tower: {
    order: 2,
    numbers: ({ owner, lane }) => (lane !== null && lane === owner.tower ? [2, 0] : null),
    roundStarts(state, seat) {
      const [tower, seed] = randomBelow(state.players[seat].lanes.length, state.seed)
      return note(withPlayer({ ...state, seed }, seat, { tower }), { type: 'tower', seat, lane: tower })
    },
  },
  star: { draws: 2 },
  moon: { roundStarts: marksOne('moon', { hidden: true }) },
  sun: { numbers: ({ held }) => (held.marks?.glowing ? [3, 3] : null), roundStarts: marksOne('sun', { glowing: true }) },
  // Never the last card of a deck, or losing a round could win the game.
  judgement: { lostRound: (state, seat) => (state.players[other(seat)].deck.length > 1 ? [{ type: 'judge' }, state.seed] : null) },
  world: { lanes: 1 },
}

/** How many more cards this player has to choose from at a free pick. */
export const choicesOf = ({ tarots }: Pick<Player, 'tarots'>) => tarots.reduce((sum, { id }) => sum + (TAROTS[id].choices ?? 0), 0)
/** How many cards this player gets whenever something lets them draw. */
export const drawsOf = ({ tarots }: Pick<Player, 'tarots'>) => Math.max(1, ...tarots.map(({ id }) => TAROTS[id].draws ?? 1))
