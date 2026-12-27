/*
 * Moving cards between piles. The top of a pile is the start of the list.
 * A game decides what its cards are: some need more than a suit and a rank, such as a card that can change.
 */

/** Moves cards from the top of one pile to the end of another, up to a hand size. */
export function drawTo<Card>(size: number, hand: Card[], pile: Card[]) {
  const count = Math.min(Math.max(size - hand.length, 0), pile.length)
  return { hand: [...hand, ...pile.slice(0, count)], pile: pile.slice(count) }
}

/** Takes the named cards out of a hand. Gives null if a name is repeated or is not in the hand. */
export function takeCards<Card>(hand: Card[], ids: string[], idOf: (card: Card) => string) {
  const wanted = new Set(ids)
  const taken = hand.filter((card) => wanted.has(idOf(card)))
  if (wanted.size !== ids.length || taken.length !== ids.length) return null
  return { taken, rest: hand.filter((card) => !wanted.has(idOf(card))) }
}
