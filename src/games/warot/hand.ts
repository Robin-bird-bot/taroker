import { isJoker } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { arrive } from './entering'
import { attack, originOf } from './fights'
import { backToDeck, backToHand, giveShield, isWinded, standIn, type Held } from './cards'
import { namedOf, perkEntry } from './log'
import { canPay, pay } from './mana'
import { perkWith } from './numbers'
import { PERKS, type PerkEffect } from './perks'
import { filled, note, openLanes, other, withLane, withPlayer, type Lane, type Perk, type WarotState } from './state'
import { costOf } from './tasks'

/*
 * Perks used from the hand: pick the card, then the lane. Adding one means an entry here, and naming it in perks.ts.
 */

export interface HandUse {
  /** Whose lanes it is used on. */
  side: 'mine' | 'theirs'
  takesTurn: boolean
  /** The lanes it can be used on right now. */
  lanes: (state: WarotState, seat: Seat) => Lane[]
  /** Why there are none. */
  nothing: string
  resolve: (state: WarotState, seat: Seat, held: Held, lane: Lane, perk: Perk) => WarotState
}

const SWAPS = ['2', '3', '4', '5', '6']

export const HAND_USES: Record<NonNullable<PerkEffect['handUse']>, HandUse> = {
  ranged: {
    side: 'theirs',
    takesTurn: true,
    lanes: (state, seat) => openLanes(state.players[other(seat)]),
    nothing: 'There is no card to attack.',
    resolve(state, seat, { key }, target) {
      const fought = attack(state, { seat, lane: 'hand', key, target })
      return fought.ok ? fought.state : state
    },
  },
  subterfuge: {
    side: 'mine',
    takesTurn: false,
    lanes: (state, seat) =>
      filled(state.players[seat]).filter((lane) => {
        const { card } = state.players[seat].lanes[lane]!
        return !isJoker(card) && SWAPS.includes(card.rank)
      }),
    nothing: 'You have no 2 to 6 in play.',
    resolve(state, seat, held, lane, perk) {
      const { hand, lanes } = state.players[seat]
      const back = lanes[lane]!
      const next = withLane(withPlayer(state, seat, { hand: [...hand.filter((other) => other !== held), backToHand(back)] }), seat, lane, standIn(held, back))
      return arrive(note(next, perkEntry(seat, perk, null, { lane, cards: [namedOf(held), namedOf(back)] })), seat, lane)
    },
  },
  'shield-pack': {
    side: 'mine',
    takesTurn: true,
    lanes: (state, seat) => filled(state.players[seat]),
    nothing: 'You have no card in play.',
    resolve(state, seat, held, lane, perk) {
      const { hand, deck, lanes } = state.players[seat]
      const next = withPlayer(state, seat, { hand: hand.filter((other) => other !== held), deck: [...deck, backToDeck(held)] })
      return note(withLane(next, seat, lane, giveShield(lanes[lane]!, 10, originOf(perk, held, seat))), perkEntry(seat, perk, null, { lane, cards: [namedOf(lanes[lane]!)], amount: 10 }))
    },
  },
}

/** The perk a card in the hand can be used for, if there is one. */
export const handPerk = (state: WarotState, seat: Seat, held: Held): Perk | null => perkWith(state.players[seat], held, 'handUse')
/** Why a card in the hand cannot be used right now, or null when it can. */
export function handProblem(state: WarotState, seat: Seat, held: Held): string | null {
  const perk = handPerk(state, seat, held)
  if (!perk) return 'That card cannot do that.'
  if (isWinded(held)) return 'It cannot be played yet.'
  if (!canPay(state.players[seat].mana, costOf(perk.id))) return 'You need more mana.'
  const { lanes, nothing } = HAND_USES[PERKS[perk.id].handUse!]
  return lanes(state, seat).length === 0 ? nothing : null
}
/** Pays for it and does it. */
export function resolveHandUse(state: WarotState, seat: Seat, held: Held, lane: Lane): WarotState {
  const perk = handPerk(state, seat, held)!
  const { takesTurn, resolve } = HAND_USES[PERKS[perk.id].handUse!]
  const done = resolve(pay(state, seat, costOf(perk.id)), seat, held, lane, perk)
  return takesTurn ? { ...done, tasks: [...done.tasks, { do: 'endTurn' }] } : done
}
