import { cardId, everyPlayingCard, type PlayingCard, type Rank, type Suit } from '../../engine/cards'
import type { Seat } from '../../engine/turns'

/** A playing card as Taroker moves it around. */
export type TableCard = PlayingCard & {
  /** Whose deck it belongs to, while someone else has it. It goes home after the round. */
  from?: Seat
  /** A Joker made by The Fool. It is in nobody's deck and is gone after the round. The number tells two apart. */
  extra?: number
  /** What it really is, by its `cardId`, while a Ritual has turned it into something else. */
  was?: string
}

/**
 * A name no other card in the game has at that moment. Two players can each bring a King of Cups to one hand.
 * A card that is turned into another keeps its name.
 */
export const keyOf = (card: TableCard): string =>
  (card.was ?? cardId(card)) + (card.from === undefined ? '' : `@${card.from}`) + (card.extra === undefined ? '' : `+${card.extra}`)

const BY_ID = new Map(everyPlayingCard().map((card) => [cardId(card), card]))
/** The card with another face. Turned back into what it really is, it is an ordinary card again. */
export function turnInto({ from, extra, was, ...old }: TableCard, face: PlayingCard): TableCard {
  const really = was ?? cardId(old as PlayingCard)
  return { ...face, ...(from !== undefined && { from }), ...(extra !== undefined && { extra }), ...(really !== cardId(face) && { was: really }) }
}
/** What the card really is. */
export const turnBack = (card: TableCard): TableCard => (card.was === undefined ? card : turnInto(card, BY_ID.get(card.was)!))

/** The card after it moves from one player's keeping to another's. */
export function handOver(card: TableCard, holder: Seat, to: Seat): TableCard {
  const { from = holder, ...rest } = card
  return from === to ? rest : { ...rest, from }
}

/** What an effect can ask about a card. A Joker leaves out whatever it does not stand for. */
export interface CardFacts {
  rank?: Rank
  suit?: Suit
}
export const isFace = ({ rank }: CardFacts) => rank === 'J' || rank === 'Q' || rank === 'K'
/** 2 to 10. Aces, face cards and Jokers without a rank are not number cards. */
export const isNumber = (card: CardFacts) => card.rank !== undefined && card.rank !== 'A' && !isFace(card)
