/*
 * The order a player keeps their own hand in. It is only how the hand is shown, so it lives on the device
 * and is not a move in the game. Special cards are the ones that are not playing cards: Tarots and items.
 */

interface Held {
  id: string
  special?: boolean
}

/** Puts a hand in the player's order. New cards join after the last playing card, new special cards at the end. */
export function inOrder<T extends Held>(order: string[], cards: T[]): T[] {
  const kept = order.flatMap((id) => cards.find((card) => card.id === id) ?? [])
  const fresh = cards.filter((card) => !order.includes(card.id))
  const place = kept.findLastIndex((card) => !card.special) + 1
  return [
    ...kept.slice(0, place),
    ...fresh.filter((card) => !card.special),
    ...kept.slice(place),
    ...fresh.filter((card) => card.special),
  ]
}

/** Moves one card to where another one is. The ones in between shift along. */
export function moveTo(ids: string[], id: string, target: string): string[] {
  const from = ids.indexOf(id)
  const to = ids.indexOf(target)
  if (from < 0 || to < 0 || from === to) return ids
  const rest = ids.filter((other) => other !== id)
  rest.splice(to, 0, id)
  return rest
}
