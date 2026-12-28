import type { Spot } from '../../games/taroker/state'

/* Names for the things on the table that can be pointed at. */

/** A hand on the table: whose it is, and which of theirs. */
export const handKey = (seat: number, index: number) => `${seat}-${index}`
export const seatKey = (seat: number) => `seat-${seat}`
/** One card or one Tarot of a hand on the table. */
export const spotKey = ({ seat, hand, card, tarot }: Spot) =>
  handKey(seat, hand) + (card !== undefined ? `-c${card}` : tarot !== undefined ? `-t${tarot}` : '')
/** A Ritual someone has in play. */
export const ritualKey = (seat: number, id: number) => `ritual-${seat}-${id}`
