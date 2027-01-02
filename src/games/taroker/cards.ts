import { cardId, everyPlayingCard, type PlayingCard, type Rank, type Suit } from '../../engine/cards'
import type { Seat } from '../../engine/turns'

/** A playing card as Taroker moves it around. */
export type TableCard = PlayingCard & {
  /** Whose deck it belongs to, while someone else has it. It goes home after the round. */
  from?: Seat
  /** Which copy it is, in a deck that its player put together. The first has no number. */
  nth?: number
  /** A Joker made by The Fool. It is in nobody's deck and is gone after the round. The number tells two apart. */
  extra?: number
  /**
   * Celestial Fool: a card that lies face down and acts as a Joker. Nobody knows what it is, so all there is here is a
   * number. The rules find the real card in `veiled` of the state.
   */
  veil?: number
  /** A Joker that does something once it is played: the Tarot that made it, which knows what. */
  made?: 'hexed-fool'
  /** Plagued Fool: it only takes the place of a card on the table and is worth nothing. */
  stand?: true
  /** What it really is, by its `cardId`, while a Ritual or a Burden has turned it into something else. */
  was?: string
  marks?: Marks
}

/** What Burdens and Celestial Moon have done to a card, until the decks are shuffled again. A card with nothing on it has no `marks`. */
export interface Marks {
  /** It caught fire. Left in the hand, it burns up when its player's next turn starts. */
  fire?: true
  /** It burned up and is worth nothing. */
  burnt?: true
  /** Its player cannot see it until their turn is over. They know it by this number, which says nothing about it. */
  blind?: number
  /** What the infection takes from it. */
  infected?: number
  /** How many times it was changed by a curse. */
  cursed?: number
  /** What Sanguine cards beside it took from it, all in all. */
  bled?: number
  /** It was Sanguine when it was played. 1: it still takes from the cards beside it in that hand. 2: it has done so, and is docile. */
  thirst?: 1 | 2
  /** How many times Celestial Moon has shone on it. It gains points for each. */
  shone?: number
}
/** The card with something changed about its marks. */
export function mark({ marks, ...card }: TableCard, change: { [Mark in keyof Marks]: Marks[Mark] | undefined }): TableCard {
  const left = Object.fromEntries(Object.entries({ ...marks, ...change }).filter(([, value]) => value))
  return Object.keys(left).length > 0 ? { ...card, marks: left as Marks } : card
}
export const isBlind = (card: TableCard) => card.marks?.blind !== undefined
/** The card as it is once it can be seen. A card is only blind while it is in a hand. */
export const open = (card: TableCard): TableCard => (isBlind(card) ? mark(card, { blind: undefined }) : card)

const BLIND = 'blind-'
/**
 * A name no other card in the game has at that moment. Two players can each bring a King of Cups to one hand.
 * A card that is turned into another keeps its name. A blind one goes by its number, so that its name gives nothing away.
 */
export const keyOf = (card: TableCard): string => (isBlind(card) ? `${BLIND}${card.marks!.blind}` : nameOf(card))
export const isBlindKey = (key: string) => key.startsWith(BLIND)
/** Stands for a blind card where only that name is known. It says nothing about what the card is. */
export const unseen = (key: string): TableCard => ({ joker: 1, marks: { blind: Number(key.slice(BLIND.length)) } })
/** What the card really is, and which copy: "cups-K", or "cups-K#2". */
export const realId = (card: TableCard): string => (card.was ?? cardId(card)) + (card.nth === undefined ? '' : `#${card.nth}`)
/** The same for what the card really is, blind or not. Only for the rules. */
export const nameOf = (card: TableCard): string =>
  realId(card) + (card.from === undefined ? '' : `@${card.from}`) + (card.extra === undefined ? '' : `+${card.extra}`) + (card.veil === undefined ? '' : `^${card.veil}`)

const BY_ID = new Map(everyPlayingCard().map((card) => [cardId(card), card]))
/** The card with another face. Turned back into what it really is, it is an ordinary card again. */
export function turnInto({ from, nth, extra, veil, made, was, marks, ...old }: TableCard, face: PlayingCard): TableCard {
  const really = was ?? cardId(old as PlayingCard)
  return { ...face, ...(from !== undefined && { from }), ...(nth !== undefined && { nth }), ...(extra !== undefined && { extra }), ...(veil !== undefined && { veil }), ...(made && { made }), ...(really !== cardId(face) && { was: really }), ...(marks && { marks }) }
}
/** A card that lay face down, once it is known. `real` is its `realId`. What happened to it stays, except a curse. */
export function lift({ from, marks }: TableCard, real: string): TableCard {
  const [id, nth] = real.split('#')
  const card: TableCard = { ...BY_ID.get(id)!, ...(from !== undefined && { from }), ...(nth !== undefined && { nth: Number(nth) }) }
  return marks ? mark({ ...card, marks }, { cursed: undefined }) : card
}
/** What the card really is. */
export const turnBack = (card: TableCard): TableCard => (card.was === undefined ? card : turnInto(card, BY_ID.get(card.was)!))

/** The card without anything that was done to it this round. One that was cursed is what it really is again. */
export function clean(card: TableCard): TableCard {
  const { marks, ...rest } = card
  return marks === undefined ? card : marks.cursed ? turnBack(rest) : rest
}

/** The card after it moves from one player's keeping to another's. */
export function handOver(card: TableCard, holder: Seat, to: Seat): TableCard {
  const { from = holder, ...rest } = open(card)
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
