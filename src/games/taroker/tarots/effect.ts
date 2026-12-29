import type { Rank } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import type { CardFacts } from '../cards'
import type { Working } from '../scoring'
import type { Pending, TarokerState } from '../state'
import type { TarokerView } from '../view'

/** The picked cards, the picked rank, or for a Ritual what was picked from its options. */
export interface Answer {
  cards?: string[]
  rank?: Rank
  picks?: string[]
}
/** What came of an answer: the new state and what to write in the log, or why it is not allowed. */
export type Answered = { state: TarokerState; cards: number; rank?: Rank; at?: Seat } | string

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
  /** Needs one or more face cards from your hand, which burn with it. */
  burnsFaces?: true

  /** What each card in the hand gains or loses. */
  card?: (card: CardFacts, working: Working) => number
  /** Doubles each card, after everything else has changed it. */
  doubles?: true
  /** What the whole hand gains or loses. */
  hand?: (cards: CardFacts[], working: Working) => number
  /** Throws every other Tarot off the hand. */
  clears?: true
  /** Its effect is on this player's other hands. */
  reaches?: true

  /** Why it cannot be played by itself right now, if it cannot. */
  problem?: (view: TarokerView) => string | null
  /** What happens when it is played by itself, or at `target`. */
  use?: (state: TarokerState, seat: Seat, target: Seat) => TarokerState
  /** What happens once its choice is answered. */
  answer?: (state: TarokerState, pending: Pending, answer: Answer) => Answered
  /** Playing it uses the turn. */
  endsTurn?: true
}
