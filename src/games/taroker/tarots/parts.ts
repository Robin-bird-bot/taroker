import type { Suit } from '../../../engine/cards'
import type { TarokerView } from '../view'
import type { TarotEffect } from './effect'

/* Small pieces that several Tarots share. */

export const needsDeck = (view: TarokerView) => (view.players[view.you].cardsToDraw === 0 ? 'Your draw pile is empty.' : null)
/** Before the first hand of a turn. Only one Tarot at a time can change what a turn is. */
export const needsFreshTurn = ({ soFar }: TarokerView) => (soFar.hands > 0 || soFar.double || soFar.trance || soFar.chain ? 'Play it at the start of your turn.' : null)

/** What the five Justices give to cards of two suits. */
export const twoSuits =
  (a: Suit, b: Suit): NonNullable<TarotEffect['card']> =>
  ({ suit }) => (suit === a || suit === b ? 2 : 0)
