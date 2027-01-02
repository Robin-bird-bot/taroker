import { isJoker, type PlayingCard } from '../../engine/cards'
import { randomBelow } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { PERKS as PERK_TEXTS } from '../../data'
import { addEffect, AFTER_TWO, isFrozen, isHidden, leaveTable, mark, reveal, type Held, type Marks } from './cards'
import { arrive } from './entering'
import { lashOut, originOf } from './fights'
import { namedOf, perkEntry } from './log'
import { canPay, pay, type Cost } from './mana'
import { numbers, perksOf, perkWith } from './numbers'
import { PERKS } from './perks'
import { filled, first, note, other, withLane, withPlayer, type Lane, type Perk, type Player, type WarotState } from './state'

/*
 * Cards that can be used while they are in play. Adding one means adding an entry to ABILITIES, and naming it
 * in perks.ts if it comes from a perk. The turn code, the bots and the table pick it up from there.
 */

export interface Use {
  seat: Seat
  /** Where the used card is, the card, and the perk that lets it do this. */
  lane: Lane
  held: Held
  perk: Perk | null
}

export interface Ability {
  /** What the button and the preview say. */
  name: string
  text: string
  cost?: Cost
  /** Does using it take the whole turn? */
  takesTurn: boolean
  /** It works once per turn. */
  once?: true
  /** It asks for something first, and is only paid for once that is picked. */
  asks?: true
  /** Why it cannot be used right now, apart from its cost. */
  problem?: (state: WarotState, use: Use) => string | null
  /** What happens. It can also leave cards to be looked at, or something else to be answered. */
  resolve: (state: WarotState, use: Use) => WarotState
}

/** An ability from a perk, with the words and the cost of the perk. */
function fromPerk(id: string, rest: Omit<Ability, 'name' | 'text' | 'cost'>): Ability {
  const { full, cost } = PERK_TEXTS.find((perk) => perk.id === id)!
  return { name: 'Use', text: full, ...(cost && { cost }), ...rest }
}
/** Turns the card up and gives it something for the round: a Taunt or a Time Bomb. */
const showing = (id: 'taunt' | 'time-bomb', marked: (perk: Perk) => Marks) =>
  fromPerk(id, {
    takesTurn: true,
    problem: (_, { held }) => (isHidden(held) ? 'A Hidden card cannot be revealed.' : held.marks?.[id === 'taunt' ? 'taunting' : 'bomb'] ? 'It does that already.' : null),
    resolve(state, { seat, lane, held, perk }) {
      const shown = reveal(mark(held, marked(perk!)))
      const next = id === 'taunt' ? addEffect(shown, { perk: perk!, attack: 0, defense: 7 }) : shown
      return note(withLane(state, seat, lane, next), perkEntry(seat, perk!, held, { lane, cards: [namedOf(held)] }))
    },
  })
/** How many cards in the hand have the suit of this card. */
const ofItsSuit = ({ hand }: Player, { card }: Held) => hand.filter((held) => !isJoker(held.card) && !isJoker(card) && held.card.suit === card.suit).length

/** A 2 becomes this card. It keeps everything that was done to it: Glowing, Hidden, a shield, and the card it is a copy of. A copy of a 2 is no 2 of its own. */
export function changeTwo(state: WarotState, seat: Seat, lane: Lane, card: PlayingCard): WarotState {
  const held = state.players[seat].lanes[lane]!
  const perk = (['changes', 'choosesChange', 'changesFree'] as const).map((does) => perkWith(state.players[seat], held, does)).find((one) => one !== null)
  const changed = held.marks?.was ? held : mark(held, { two: held.card })
  const next = note(withLane(state, seat, lane, { ...changed, card }), { type: 'ability', seat, lane, ability: 'two', card: held.card, became: card, ...(perk && { perk }) })
  return perksOf(state.players[seat], held).reduce((now, one) => PERKS[one.id].changes?.(now, { seat, key: held.key, origin: originOf(one, held, seat) }) ?? now, next)
}

export const ABILITIES: Record<string, Ability> = {
  joker: {
    name: 'Use',
    text: 'Reveal all of the opponent’s cards in play, then discard this Joker.',
    takesTurn: true,
    resolve(state, { seat, lane, held }) {
      const them = other(seat)
      const shown = state.players[them].lanes.flatMap((theirs, at) => (theirs && !isHidden(theirs) ? [{ seat: them, lane: at, card: theirs.card, lost: false, numbers: numbers(state.players, them, theirs, at) }] : []))
      const gone = withPlayer(withLane(state, seat, lane, null), seat, { lost: [...state.players[seat].lost, leaveTable(held)] })
      return { ...note(gone, { type: 'ability', seat, lane, ability: 'joker', card: held.card }), pending: { type: 'look', seats: [seat], why: 'joker', shown } }
    },
  },
  two: {
    name: 'Use',
    text: 'Turn this 2 into a random card from 3 to Ace. If it lives through the round, it is a 2 again.',
    takesTurn: true,
    resolve(state, { seat, lane, held }) {
      const [pick, seed] = randomBelow(AFTER_TWO.length, state.seed)
      const perk = perkWith(state.players[seat], held, 'choosesChange')
      if (!perk) return changeTwo({ ...state, seed }, seat, lane, AFTER_TWO[pick])
      // The second one is drawn in the same way, but never the same card again: there would be nothing to choose.
      const [more, then] = randomBelow(AFTER_TWO.length - 1, seed)
      return first({ ...state, seed: then }, { do: 'intel', seat, perk, lane, cards: [AFTER_TWO[pick], AFTER_TWO.toSpliced(pick, 1)[more]] })
    },
  },
  mine: fromPerk('mine', {
    takesTurn: false,
    once: true,
    problem: (_, { held }) => (held.marks?.armed ? 'It is armed already.' : null),
    resolve: (state, { seat, lane, held }) => note(withLane(state, seat, lane, mark(held, { armed: true })), { type: 'armed', seat, lane, card: held.card }),
  }),
  'lash-out': fromPerk('lash-out', { takesTurn: true, resolve: (state, { seat, lane }) => lashOut(state, seat, lane) }),
  necromancer: fromPerk('necromancer', {
    takesTurn: true,
    problem: (state, { seat }) => (state.players[seat].lost.length === 0 ? 'Your discard pile is empty.' : null),
    resolve(state, { seat, lane, held }) {
      const { lost } = state.players[seat]
      const back = lost.at(-1)!
      const next = withPlayer(state, seat, { lost: [...lost.slice(0, -1), leaveTable(held)] })
      return arrive(note(withLane(next, seat, lane, back), { type: 'swap', seat, lane, out: namedOf(held), in: namedOf(back) }), seat, lane)
    },
  }),
  shapeshifter: fromPerk('shapeshifter', {
    takesTurn: true,
    asks: true,
    problem: (state, { seat, held }) =>
      held.marks?.was ? 'It is a copy already.' : state.players[seat].hand.every(({ card }) => isJoker(card)) ? 'You have no card to copy.' : null,
    resolve: (state, { seat, lane, perk }) => first(state, { do: 'shapeshifter', seat, lane, perk: perk! }),
  }),
  devouring: fromPerk('devouring', {
    takesTurn: false,
    once: true,
    asks: true,
    problem: (state, { seat }) => (state.players[seat].hand.length === 0 ? 'You have no cards in your hand.' : null),
    resolve: (state, { seat, lane, perk }) => first(state, { do: 'devouring', seat, lane, perk: perk! }),
  }),
  lamb: fromPerk('lamb', {
    takesTurn: true,
    problem: (state, { seat, held }) => (held.marks?.lamb ? 'It is a lamb already.' : filled(state.players[seat]).length < 2 ? 'You have no other card in play.' : null),
    resolve: (state, { seat, lane, held, perk }) => note(withLane(state, seat, lane, mark(held, { lamb: true })), perkEntry(seat, perk!, held, { lane, cards: [namedOf(held)] })),
  }),
  mighty: fromPerk('mighty', {
    takesTurn: false,
    problem: (state, { seat, held }) => (ofItsSuit(state.players[seat], held) === 0 ? 'You have no card of its suit in your hand.' : null),
    resolve(state, { seat, lane, held, perk }) {
      const amount = ofItsSuit(state.players[seat], held)
      const next = withLane(state, seat, lane, addEffect(held, { ...originOf(perk!, held, seat), attack: amount, defense: 0, turns: 1 }))
      return note(next, perkEntry(seat, perk!, held, { lane, cards: [namedOf(held)], amount }))
    },
  }),
  organize: fromPerk('organize', {
    takesTurn: true,
    problem: (state, { seat }) => (filled(state.players[seat]).some((lane) => state.players[other(seat)].lanes[lane]) ? null : 'None of your cards has one across from it.'),
    resolve(state, { seat, held, perk }) {
      const { lanes } = state.players[seat]
      const cards = filled(state.players[seat]).map((lane) => ({ lane, key: lanes[lane]!.key }))
      return first(note(state, perkEntry(seat, perk!, held)), { do: 'organize', seat, cards })
    },
  }),
  'time-bomb': showing('time-bomb', (perk) => ({ bomb: perk })),
  taunt: showing('taunt', () => ({ taunting: true })),
}

const rankAbility = (card: PlayingCard) => (isJoker(card) ? 'joker' : card.rank === '2' ? 'two' : null)
/** What a card can be used for: because of its rank, and because of its perks. */
export function abilitiesOf(player: Pick<Player, 'tarots'>, held: Pick<Held, 'card' | 'marks'>): string[] {
  return [rankAbility(held.card), ...perksOf(player, held).map(({ id }) => PERKS[id].ability)].filter((id) => typeof id === 'string')
}
const useOf = (state: WarotState, seat: Seat, lane: Lane, id: string): Use => {
  const held = state.players[seat].lanes[lane]!
  return { seat, lane, held, perk: perksOf(state.players[seat], held).find((perk) => PERKS[perk.id].ability === id) ?? null }
}

/** Changing a 2 with Swift Shift is the only thing whose cost in turns depends on the card. */
export const takesTurn = (state: WarotState, seat: Seat, lane: Lane, id: string) =>
  ABILITIES[id].takesTurn && !(id === 'two' && perkWith(state.players[seat], state.players[seat].lanes[lane]!, 'changesFree'))

/** Why a card in play cannot be used for this right now, or null when it can. */
export function abilityProblem(state: WarotState, seat: Seat, lane: Lane, id: string): string | null {
  const { cost, once, problem } = ABILITIES[id]
  if (isFrozen(state.players[seat].lanes[lane]!)) return 'It is frozen.'
  if (once && state.players[seat].used.includes(id)) return 'It works once per turn.'
  if (cost && !canPay(state.players[seat].mana, cost)) return 'You need more mana.'
  return problem?.(state, useOf(state, seat, lane, id)) ?? null
}
/** Pays for an ability and does it. */
export function resolveAbility(state: WarotState, seat: Seat, lane: Lane, id: string): WarotState {
  const { cost, once, asks, resolve } = ABILITIES[id]
  const paid = cost && !asks ? pay(state, seat, cost) : state
  const next = once && !asks ? withPlayer(paid, seat, { used: [...paid.players[seat].used, id] }) : paid
  const done = resolve(next, useOf(state, seat, lane, id))
  return takesTurn(state, seat, lane, id) ? { ...done, tasks: [...done.tasks, { do: 'endTurn' }] } : done
}
