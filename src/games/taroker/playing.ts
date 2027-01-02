import { isJoker } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { keyOf, type TableCard } from './cards'
import { constellation } from './constellations'
import { drawCards, handsPerTurn, worksFor } from './drawing'
import type { HandId } from './hands'
import { having, RITUALS } from './rituals'
import { asPlayed } from './scoring'
import { withPlayer, type HandRef, type Player, type SoFar, type TarokerState } from './state'
import { TAROTS } from './tarots'
import { endTurn, later } from './tasks'
import { giveBack } from './underSky'

/* Most turns have one hand. These say when there can be another, and what happens after each. */

/** How many hands Corrupted Hanged Man makes of a turn. */
const CHAIN = 2
/** How many cards Fiery Chariot draws between its two hands. */
const BETWEEN = 3

type Turn = Pick<TarokerState, 'constellation' | 'raceOver'> & { turn: Seat; soFar: Pick<SoFar, 'hands' | 'double' | 'chain' | 'trance'>; players: readonly Pick<Player, 'handsLeft' | 'active'>[] }
/** Whether another hand can be played in this turn after the last one, and whether that is free or costs one like any other. */
export function nextHand({ players, turn, constellation: sky, soFar: { hands, double, chain = [], trance } }: Turn): 'free' | 'costs' | null {
  if (trance) return 'free'
  if (hands === 0) return null
  if ((chain.length > 0 && chain.length < CHAIN) || (double && hands === 1)) return 'free'
  // In a race everyone plays one hand at a time.
  return players[turn].handsLeft > 0 && !constellation(sky).race && hands < handsPerTurn(players[turn]) ? 'costs' : null
}
/** Whether the turn goes on after a hand of this kind as if it had not been played. */
export const goesOn = ({ constellation: sky, soFar: { chain, trance } }: Pick<Turn, 'constellation' | 'soFar'>, hand: HandId) => !chain && !trance && constellation(sky).goesOn?.(hand) === true
/** Whether the player whose turn it is can play another hand in the same turn, or say that they are done. */
export const canPlayMore = (state: Turn) => nextHand(state) !== null
/** Everyone plays one hand at a time, free of charge, until somebody has enough points. */
export const isRacing = ({ constellation: sky, raceOver }: Pick<Turn, 'constellation' | 'raceOver'>) => constellation(sky).race !== undefined && !raceOver
/** How many of the player's hands the next one uses up, if it is of this kind. */
export function costOf(state: Turn, hand?: HandId): number {
  return isRacing(state) || nextHand(state) === 'free' || (hand !== undefined && goesOn(state, hand)) ? 0 : 1
}

/** Ends a turn in which another hand could have been played. Two hands a turn is a rule and not an offer, so that one is lost. */
export function letGo(state: TarokerState, seat: Seat): TarokerState {
  const isLost = nextHand(state) === 'costs' && state.soFar.hands < handsPerTurn(state.players[seat])
  return endTurn(isLost ? withPlayer(state, seat, ({ handsLeft }) => ({ handsLeft: handsLeft - 1 })) : state, seat)
}

interface Played {
  seat: Seat
  id: number
  hand: HandId
  cards: TableCard[]
}
/** Everything that anyone gets for a hand that has been played. */
export function payBounties(state: TarokerState, { seat: by, id, hand, cards }: Played): TarokerState {
  const { kings } = state.soFar
  let next: TarokerState = { ...state, soFar: { ...state.soFar, kings: kings + cards.filter((card) => !isJoker(card) && card.rank === 'K').length } }
  for (const seat of state.inRound) {
    for (const { id: ritual } of having(worksFor(state, seat), 'handPlayed')) next = RITUALS[ritual].handPlayed!(next, seat, { by, hand, cards, kings })
  }
  const on: HandRef = { seat: by, id }
  for (const card of cards) if (card.made) next = TAROTS[card.made].cardPlayed!(next, on, keyOf(card))
  return next
}

/** Bounties are paid. Then the turn goes on if there is another hand in it, or ends. */
export function afterHand(state: TarokerState, played: Played): TarokerState {
  const { seat: by, id, hand } = played
  const { hands, chain } = state.soFar
  const isExtra = goesOn(state, hand)
  let next = payBounties({ ...state, soFar: { ...state.soFar, hands: hands + (isExtra ? 0 : 1), ...(chain && { chain: [...chain, hand] }) } }, played)
  const lies = next.players[by].played.find((each) => each.id === id)
  const { handPlayed, tarotsBack } = constellation(state.constellation)
  if (lies) next = handPlayed?.(next, by, hand, lies.cards.map(asPlayed)) ?? next
  if (typeof tarotsBack === 'number') next = giveBack(next, by)
  if (isExtra) return later(next, { do: 'drawUp', seat: by, isMidTurn: true }, ...(hands > 0 ? [{ do: 'playMore', seat: by } as const] : []))
  if (!canPlayMore(next)) return endTurn(next, by)
  if (next.soFar.double && next.soFar.hands === 1) next = drawCards(next, by, BETWEEN)
  const isDrawing = next.soFar.chain !== undefined && nextHand(next) === 'free' && !next.soFar.trance
  return later(next, ...(isDrawing ? [{ do: 'drawUp', seat: by, isMidTurn: true } as const] : []), { do: 'playMore', seat: by })
}
/** With no cards for it, there is no other hand. */
export const playMore = (state: TarokerState, seat: Seat) => (state.players[seat].hand.length > 0 ? state : letGo(state, seat))
