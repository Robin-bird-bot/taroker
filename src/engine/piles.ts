import { cardId, type PlayingCard } from './cards'

/** Moves cards from the top of one pile to the end of another. The top is the start of the list. */
export function drawTo(size: number, hand: PlayingCard[], pile: PlayingCard[]) {
  const count = Math.min(Math.max(size - hand.length, 0), pile.length)
  return { hand: [...hand, ...pile.slice(0, count)], pile: pile.slice(count) }
}

/** Takes the named cards out of a hand. Gives null if a name is repeated or is not in the hand. */
export function takeCards(hand: PlayingCard[], ids: string[]) {
  const wanted = new Set(ids)
  const taken = hand.filter((card) => wanted.has(cardId(card)))
  if (wanted.size !== ids.length || taken.length !== ids.length) return null
  return { taken, rest: hand.filter((card) => !wanted.has(cardId(card))) }
}
