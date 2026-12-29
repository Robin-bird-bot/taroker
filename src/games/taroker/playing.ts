import { isJoker, type Suit } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { keyOf, type TableCard } from './cards'
import { handsPerTurn, worksFor } from './drawing'
import type { HandId } from './hands'
import { having, RITUALS } from './rituals'
import { tarotOf, withPlayer, type HandRef, type Player, type SoFar, type TarokerState } from './state'
import { TAROTS } from './tarots'
import { settlePoints } from './tarots/onHand'
import { endTurn, later } from './tasks'

/* Most turns have one hand. These say when there can be another, and what happens after each. */

/** How many hands Corrupted Hanged Man makes of a turn. */
const CHAIN = 3

type Turn = { turn: Seat; soFar: Pick<SoFar, 'hands' | 'more' | 'chain' | 'trance'>; players: readonly Pick<Player, 'handsLeft' | 'active'>[] }
/** Whether another hand can be played in this turn after the last one, and whether that is free or costs one like any other. */
export function nextHand({ players, turn, soFar: { hands, more = 0, chain = [], trance } }: Turn): 'free' | 'costs' | null {
  if (trance) return 'free'
  if (hands === 0) return null
  if (chain.length > 0 && chain.length < CHAIN) return 'free'
  return players[turn].handsLeft > 0 && hands < handsPerTurn(players[turn]) + more ? 'costs' : null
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

/** Bounties are paid, and Tarots that waited for a hand get it. Then the turn goes on if there is another hand in it, or ends. */
export function afterHand(state: TarokerState, { seat: by, id, hand, cards }: { seat: Seat; id: number; hand: HandId; cards: TableCard[] }): TarokerState {
  const { kings, hands, suits, chain, pairs = [] } = state.soFar
  const now: Suit[][] = [...suits, [...new Set(cards.flatMap((card) => (isJoker(card) ? [] : [card.suit])))]]
  let next: TarokerState = {
    ...state,
    soFar: {
      ...state.soFar,
      hands: hands + 1,
      kings: kings + cards.filter((card) => !isJoker(card) && card.rank === 'K').length,
      suits: now,
      ...(chain && { chain: [...chain, hand] }),
      ...(pairs.length > 0 && { pairs: pairs.filter(({ first }) => first >= hands) }),
    },
  }
  for (const seat of state.inRound) {
    for (const { id: ritual } of having(worksFor(state, seat), 'handPlayed')) next = RITUALS[ritual].handPlayed!(next, seat, { by, hand, cards, kings })
  }
  for (const { held, on, first } of pairs) {
    if (first < hands) next = settlePoints(next, { by, held, on }, TAROTS[tarotOf(held)].pairs!(now[first], now[hands]))
  }
  const on: HandRef = { seat: by, id }
  for (const card of cards) if (card.made) next = TAROTS[card.made].cardPlayed!(next, on, keyOf(card))
  if (!canPlayMore(next)) return endTurn(next, by)
  const isDrawing = next.soFar.chain !== undefined && nextHand(next) === 'free' && !next.soFar.trance
  return later(next, ...(isDrawing ? [{ do: 'drawUp', seat: by, isMidTurn: true } as const] : []), { do: 'playMore', seat: by })
}
/** With no cards for it, there is no other hand. */
export const playMore = (state: TarokerState, seat: Seat) => (state.players[seat].hand.length > 0 ? state : letGo(state, seat))
