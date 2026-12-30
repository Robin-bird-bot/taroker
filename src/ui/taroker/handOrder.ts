import { keyOf } from '../../games/taroker/cards'
import type { RitualId } from '../../games/taroker/state'
import type { TarokerView } from '../../games/taroker/view'
import { isTarot } from './picks'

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

/** What of a game is needed here, for the player of this device. */
type Own = Pick<TarokerView, 'hand' | 'blind' | 'rituals' | 'round' | 'tiebreak'>
/** The names of all your cards as they lie, also of those you cannot see. */
function heldBy({ hand, blind }: Own): string[] {
  const keys = hand.map(keyOf)
  for (const { key, at } of blind) keys.splice(at, 0, key)
  return keys
}

/** The names of your cards in the order you made, for the game. Whatever is not in it stays behind the others. */
export function orderFor(view: Own, order: string[]): string[] {
  const keys = heldBy(view)
  const known = order.filter((id) => keys.includes(id))
  return [...known, ...keys.filter((key) => !known.includes(key))]
}
/** Without the cards that have left your hand. One that comes back later is a new card. */
export function stillHeld(view: Own, order: string[]): string[] {
  const held = heldBy(view)
  return order.filter((id) => isTarot(id) || held.includes(id))
}

/** What a device keeps beside the game: how you hold your cards, and which new Rituals you have not turned over yet. */
export interface Kept {
  order: string[]
  closed: RitualId[]
}
/** Every round and tiebreak deals a fresh hand, and a fresh hand has no order yet. Tarots stay as you had them. The new Rituals are drawn face down. */
export function keepUp({ order, closed }: Kept, before: Own, after: Own): Kept {
  if (before.round === after.round && before.tiebreak === after.tiebreak) return { order: stillHeld(after, order), closed }
  return { order: order.filter(isTarot), closed: after.rituals.filter((id) => !before.rituals.includes(id)) }
}
