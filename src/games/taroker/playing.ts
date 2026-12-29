import { isJoker } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { keyOf, type TableCard } from './cards'
import { drawCards, handsPerTurn, worksFor } from './drawing'
import type { HandId } from './hands'
import { having, RITUALS } from './rituals'
import { withPlayer, type HandRef, type Player, type SoFar, type TarokerState } from './state'
import { TAROTS } from './tarots'
import { endTurn, later } from './tasks'

/* Most turns have one hand. These say when there can be another, and what happens after each. */

/** How many hands Corrupted Hanged Man makes of a turn. */
const CHAIN = 3
/** How many cards Fiery Chariot draws between its two hands. */
const BETWEEN = 3

type Turn = { turn: Seat; soFar: Pick<SoFar, 'hands' | 'double' | 'chain' | 'trance'>; players: readonly Pick<Player, 'handsLeft' | 'active'>[] }
/** Whether another hand can be played in this turn after the last one, and whether that is free or costs one like any other. */
export function nextHand({ players, turn, soFar: { hands, double, chain = [], trance } }: Turn): 'free' | 'costs' | null {
  if (trance) return 'free'
  if (hands === 0) return null
  if ((chain.length > 0 && chain.length < CHAIN) || (double && hands === 1)) return 'free'
  return players[turn].handsLeft > 0 && hands < handsPerTurn(players[turn]) ? 'costs' : null
}
/** Whether the player whose turn it is can play another hand in the same turn, or say that they are done. */
export const canPlayMore = (state: Turn) => nextHand(state) !== null
/** How many of the player's hands the next one uses up. */
export const costOf = (state: Turn) => (nextHand(state) === 'free' ? 0 : 1)

/** Ends a turn in which another hand could have been played. Two hands a turn is a rule and not an offer, so that one is lost. */
export function letGo(state: TarokerState, seat: Seat): TarokerState {
  const isLost = nextHand(state) === 'costs' && state.soFar.hands < handsPerTurn(state.players[seat])
  return endTurn(isLost ? withPlayer(state, seat, ({ handsLeft }) => ({ handsLeft: handsLeft - 1 })) : state, seat)
}

/** Bounties are paid. Then the turn goes on if there is another hand in it, or ends. */
export function afterHand(state: TarokerState, { seat: by, id, hand, cards }: { seat: Seat; id: number; hand: HandId; cards: TableCard[] }): TarokerState {
  const { kings, hands, chain } = state.soFar
  let next: TarokerState = {
    ...state,
    soFar: {
      ...state.soFar,
      hands: hands + 1,
      kings: kings + cards.filter((card) => !isJoker(card) && card.rank === 'K').length,
      ...(chain && { chain: [...chain, hand] }),
    },
  }
  for (const seat of state.inRound) {
    for (const { id: ritual } of having(worksFor(state, seat), 'handPlayed')) next = RITUALS[ritual].handPlayed!(next, seat, { by, hand, cards, kings })
  }
  const on: HandRef = { seat: by, id }
  for (const card of cards) if (card.made) next = TAROTS[card.made].cardPlayed!(next, on, keyOf(card))
  if (!canPlayMore(next)) return endTurn(next, by)
  if (next.soFar.double && next.soFar.hands === 1) next = drawCards(next, by, BETWEEN)
  const isDrawing = next.soFar.chain !== undefined && nextHand(next) === 'free' && !next.soFar.trance
  return later(next, ...(isDrawing ? [{ do: 'drawUp', seat: by, isMidTurn: true } as const] : []), { do: 'playMore', seat: by })
}
/** With no cards for it, there is no other hand. */
export const playMore = (state: TarokerState, seat: Seat) => (state.players[seat].hand.length > 0 ? state : letGo(state, seat))
