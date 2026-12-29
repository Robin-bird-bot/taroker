import type { Rank, Suit } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import type { CardFacts, TableCard } from '../cards'
import type { HandId } from '../hands'
import type { Working } from '../scoring'
import type { HandRef, HeldTarot, Pending, TarokerState, TarotPick } from '../state'
import type { PowerUse } from '../rituals/effect'
import type { TarokerView } from '../view'

/** The picked cards, the picked rank, or for a Ritual what was picked from its options. */
export interface Answer {
  cards?: string[]
  rank?: Rank
  picks?: string[]
}
/** What came of an answer: the new state and what to write in the log, or why it is not allowed. */
export type Answered = { state: TarokerState; cards: number; rank?: Rank; at?: Seat } | string

/** What a Tarot can ask about the hand it lies on. */
export interface OnHand {
  hand: HandId
  /** The cards as they are, and as Tarots see them: without a rank or a suit on Jokers. */
  cards: TableCard[]
  faces: CardFacts[]
  /** How many Burdens its player has. */
  burdens: number
}
/** One card of that hand: its place, and the name it goes by. */
export interface OnCard extends OnHand {
  at: number
  key: string
}
/** Where a Tarot has landed, and who played it. */
export interface Landed {
  by: Seat
  held: HeldTarot
  on: HandRef
  /** That hand is being played right now. */
  isNew?: true
}
/** A hand that a Tarot might go on. `left` are the cards its player still holds then, without those they cannot see. */
export interface Target {
  seat: Seat
  cards: TableCard[]
  left: TableCard[]
  /** How many they still hold, seen or not. */
  count: number
  /** It is being played right now, together with the Tarot. */
  isNew: boolean
}

export interface TarotEffect {
  /**
   * How it may be played.
   * - `alone`: by itself, before playing a hand or discarding
   * - `on`: on any hand on the table
   * - `on-or-with`: on any hand on the table, or as part of the hand being played
   * - `player`: at a rival
   */
  play: 'alone' | 'on' | 'on-or-with' | 'player'
  /** Only goes on a High Card. */
  highCardOnly?: true
  /** Only goes on your own hands. */
  mine?: true
  /** Why it cannot go on this hand, if it cannot. */
  fits?: (view: TarokerView, target: Target) => string | null
  /** `fits` says something about the cards of the hand, so they all have to be seen first. */
  needsSight?: true
  /** Needs one or more face cards from your hand, which burn with it. */
  burnsFaces?: true

  /** What each card in the hand gains or loses. */
  card?: (card: CardFacts, working: Working, on: OnCard) => number
  /** Doubles each card, after everything else has changed it. */
  doubles?: true
  /** What the whole hand gains or loses. */
  hand?: (cards: CardFacts[], working: Working, on: OnHand) => number
  /** Throws every other Tarot off the hand. */
  clears?: true
  /** Its effect is on this player's other hands. */
  reaches?: true

  /** Why it cannot be played by itself right now, if it cannot. */
  problem?: (view: TarokerView) => string | null
  /** What happens when it is played by itself, or at `target`. */
  use?: (state: TarokerState, seat: Seat, target: Seat, held: HeldTarot) => TarokerState
  /** What happens once its choice is answered. */
  answer?: (state: TarokerState, pending: Pending, answer: Answer) => Answered
  /** What happens when it has landed on a hand. */
  lands?: (state: TarokerState, at: Landed) => TarokerState
  /** What happens once it has been told what to do. Gives a reason if the answer is no good. */
  picked?: (state: TarokerState, pending: TarotPick, picks: string[]) => TarokerState | string
  /** The cards to show with its question. Without them it shows what the options stand for. */
  shows?: (state: TarokerState, pending: TarotPick) => TableCard[] | undefined
  /** What it settles on when its player plays a second hand in the turn: the suits of both. */
  pairs?: (first: Suit[], second: Suit[]) => number
  /** What it does after the last turn of the round. Those with a lower `lateOrder` go first. */
  late?: (state: TarokerState, at: Landed) => TarokerState
  lateOrder?: number
  /** What happens when a card that it made is played as part of the hand `on`. `key` is the name of the card. */
  cardPlayed?: (state: TarokerState, on: HandRef, key: string) => TarokerState
  /** What happens each time its player has drawn back up, until the round ends. */
  drewUp?: (state: TarokerState, seat: Seat) => TarokerState
  /** A card power that comes with it once it is on the table, for whoever it is about. */
  options?: (view: TarokerView) => PowerUse[]
  power?: (state: TarokerState, seat: Seat, use: PowerUse) => TarokerState
  /** Playing it uses the turn. */
  endsTurn?: true
}
