import { keyOf } from '../../games/taroker/cards'
import type { TarokerState } from '../../games/taroker/state'

/*
 * The order you keep your hand in. That of the playing cards is part of the game: Burdens reach the cards beside them.
 * Where the Tarots stand between them is only how it is shown. While something is played out the table is a step behind
 * the game, so the order you made is also kept by itself, and shows at once.
 */

/** Puts what is held in that order. A new card goes behind the one it follows in the game, a new Tarot to the end. */
export function handInOrder<T extends { id: string; special?: boolean }>(order: string[], cards: T[]): T[] {
  const row = order.flatMap((id) => cards.find((card) => card.id === id) ?? [])
  let last: T | null = null
  for (const card of cards) {
    if (!order.includes(card.id)) {
      if (card.special) row.push(card)
      else row.splice(last ? row.indexOf(last) + 1 : 0, 0, card)
    }
    if (!card.special) last = card
  }
  return row
}

/** The names of someone's cards in the order they made, for the game. Whatever is not in it stays behind the others. */
export function orderFor(state: TarokerState, seat: number, order: string[]): string[] {
  const keys = state.players[seat].hand.map(keyOf)
  const known = order.filter((id) => keys.includes(id))
  return [...known, ...keys.filter((key) => !known.includes(key))]
}
