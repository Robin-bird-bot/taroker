import { isJoker } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import { burdenOf } from '../burdens'
import { keyOf, type TableCard } from '../cards'
import { taroker, type TarokerAction } from '../rules'
import type { TarokerState } from '../state'
import type { TarokerView } from '../view'
import { cardWorth } from './judge'

/*
 * How a bot keeps its cards in order. Infection reaches the cards beside a sick one, and Sanguine cards drain those
 * of other suits beside them. So the thirsty ones lie together at one end, the sick ones beside them, and between those
 * and the healthy cards lies whatever is worth the least.
 */

const isSick = (card: TableCard) => card.marks?.infected !== undefined && !card.marks.burnt

/** The order a bot wants its cards in, or null when they lie well already or it does not matter. */
export function tidy(view: TarokerView): string[] | null {
  const suit = burdenOf(view.players[view.you].burdens, 'corrupted')?.suit
  const isThirsty = (card: TableCard) => suit !== undefined && !isJoker(card) && card.suit === suit
  if (!view.hand.some((card) => isSick(card) || isThirsty(card))) return null
  const group = (card: TableCard) => (isThirsty(card) ? (isSick(card) ? 2 : 3) : isSick(card) ? 1 : 0)
  const inOrder = view.hand
    .map((card, i) => ({ card, i, group: group(card), worth: cardWorth(view, card) }))
    .sort((a, b) => a.group - b.group || b.worth - a.worth || a.i - b.i)
    .map(({ card }) => keyOf(card))
  // Nobody knows what the ones they cannot see are, so those go where they would lose the least: far from the sick.
  const order = [...view.blind.map(({ key }) => key), ...inOrder]
  const now = view.hand.map(keyOf)
  for (const { key, at } of view.blind) now.splice(at, 0, key)
  return order.join() === now.join() ? null : order
}

/** Whether there is anything about someone's cards that makes their order matter. */
const matters = ({ players }: TarokerState, seat: Seat) => {
  const { hand, burdens } = players[seat]
  return hand.length > 1 && (burdens.some(({ id }) => id === 'corrupted') || hand.some(isSick))
}
/** These players put their cards in order. A person would do that while the others play. */
export const tidyUp = (state: TarokerState, seats: readonly Seat[]): TarokerState => tidied(state, seats).state
/** The same, with the moves they made for it. */
export function tidied(state: TarokerState, seats: readonly Seat[]): { state: TarokerState; moves: TarokerAction[] } {
  const moves: TarokerAction[] = []
  for (const seat of seats) {
    if (!matters(state, seat)) continue
    const order = tidy(taroker.viewFor(state, seat))
    if (!order) continue
    const move: TarokerAction = { type: 'arrange', seat, order }
    const result = taroker.applyAction(state, move)
    if (!result.ok) continue
    state = result.state
    moves.push(move)
  }
  return { state, moves }
}
