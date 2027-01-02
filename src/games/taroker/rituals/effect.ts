import type { PlayingCard, SuitedCard } from '../../../engine/cards'
import type { Seed } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import type { TableCard } from '../cards'
import type { HandId, Reading } from '../hands'
import type { Pending, RitualId, Spot, TarokerState, Work } from '../state'
import type { Theme } from '../themes'
import type { TarokerView } from '../view'

/** What a Potion can ask about the hand it is poured on. */
export interface HandFacts {
  hand: HandId
  /** How many cards it was played with. */
  size: number
  /** Its player played this kind of hand before in the round. */
  repeats: boolean
  /** Played right after another hand, with no discard in between. */
  follows: boolean
}
/** One way to use a card power: the cards from your hand it takes, and what it is used on. */
export interface PowerUse {
  cards: string[]
  on?: Spot
  /** Your own hand on the table that gets the card. */
  to?: number
}
/** The number of this copy of a Ritual, from the number the Ritual has in the data. */
export type Copy = (id: RitualId) => RitualId
export type PickPending = Extract<Pending, { type: 'pick'; ritual: RitualId }>

/** More hands or discards for this round. */
export interface Gives {
  hands?: number
  discards?: number
}
/**
 * What a Ritual does, as pieces that join in at certain moments. Each uses only the pieces it needs.
 * The engine, the altar and the bots all read these, so a new Ritual is one new entry and nothing else.
 * `seat` is always the player who has it in play.
 */
export interface RitualEffect {
  // ---- on the altar
  /** Goes on the altar together with one of these Rituals from the hand. */
  attaches?: (id: RitualId) => boolean
  /** Finds one of these in a pile and plays it in its place. */
  finds?: { in: 'usedRituals' | 'ritualDeck'; fits: (id: RitualId) => boolean }
  /** Goes around one of these, without taking up a place. */
  wraps?: (id: RitualId) => boolean
  /** Why it would do nothing if it were played now, if so. */
  problem?: (view: TarokerView) => string | null
  /** It would have nothing to do right now, though it can go on the altar: by the time it starts, it may have. */
  isIdle?: (state: TarokerState, seat: Seat) => boolean
  /** Never offered by Tome of Rituals. */
  notOffered?: true
  /** A second one at the same time would change nothing, so it cannot be played while the first is at work. */
  once?: true

  // ---- the numbers of the round
  /** More cards to hold. */
  holds?: number
  /** Hands played in one turn, if not one. */
  handsPerTurn?: number
  /** Hands may be played face down. */
  faceDown?: true

  // ---- the deck, and drawing from it
  /** Cards that are not in the deck while it lasts. */
  lacks?: (card: SuitedCard, work: Work) => boolean
  /** Shuffles the deck in its own way. */
  arranges?: (deck: TableCard[], seed: Seed) => [TableCard[], Seed]
  /** Puts one of these on top of the deck, if there is one. */
  tops?: (card: TableCard) => boolean
  /** Turns a card into another as it is drawn. `drawn` is what it was in the deck. */
  turns?: (card: SuitedCard, drawn: SuitedCard, work: Work, seed: Seed) => [PlayingCard, Seed]
  /** Cards that never stay in the hand. Each is replaced and gives a point. */
  eats?: (card: TableCard) => boolean
  /** What has to be true of the hand whenever cards have come into it. */
  settles?: (state: TarokerState, seat: Seat) => TarokerState
  /** Looks at the first hand of the round once. */
  firstHand?: (state: TarokerState, seat: Seat) => TarokerState
  /** When drawing back up, each card may be the top one of the discard pile instead. */
  offersDiscards?: true
  /** When drawing back up, one card more is drawn, and one of them is discarded. */
  drawsSpare?: true
  /** Shows its player the next cards of their draw pile. */
  showsNext?: number
  /** Ritual cards and Tarots drawn on top of the usual ones, at the start of each round. */
  extraRituals?: number
  extraTarots?: number

  // ---- reading and scoring hands
  reading?: Reading
  /** What a card gains. `loses` is true when the Constellation took something from it. */
  card?: (card: TableCard, loses: boolean) => number
  /** What a whole hand gains. */
  hand?: (hand: HandFacts) => number
  /** This card cannot lose value. */
  protects?: (card: TableCard, work: Work) => boolean
  /** Tarots its player puts on other players' hands take away what they would add. */
  reverses?: true

  // ---- Burdens
  /** It only makes sense with Burdens, so a game without them does not have it. */
  aboutBurdens?: true
  /** Its player cannot get this Burden. */
  blocks?: Theme
  /** The Burdens of its player's Tarots come at once, and all of them are gone after the round. */
  mends?: true
  /** This many Burdens have just ended, of any player. */
  burdensEnded?: (state: TarokerState, seat: Seat, count: number) => TarokerState

  // ---- moments
  /** It starts to work: when it is played, and again each round for one that is still there. It may ask something. */
  enters?: (state: TarokerState, seat: Seat, isAgain: boolean) => TarokerState
  /** What was asked has been answered. Gives a reason if the answer is no good. */
  chosen?: (state: TarokerState, pending: PickPending, picks: string[]) => TarokerState | string
  /** The other thing it does, when `later` in `tasks.ts` says so. */
  late?: (state: TarokerState, seat: Seat, count: number) => TarokerState
  turnStarts?: (state: TarokerState, seat: Seat) => TarokerState
  /** `threw` are the cards of a discard turn, or null after any other turn. Before drawing back up. */
  turnEnds?: (state: TarokerState, seat: Seat, threw: TableCard[] | null) => TarokerState
  /** Its player threw cards away: in a discard turn, or for a card power. */
  discarded?: (state: TarokerState, seat: Seat, cards: TableCard[], isTurn: boolean) => TarokerState
  /** Somebody played a hand. `kings` is how many Kings they had played before in this turn. */
  handPlayed?: (state: TarokerState, seat: Seat, played: { by: Seat; hand: HandId; cards: TableCard[]; kings: number }) => TarokerState
  /** Somebody played a Tarot, on a hand of `on` if it was put on one. `nth` counts those of this turn. */
  tarotPlayed?: (state: TarokerState, seat: Seat, played: { by: Seat; on?: Seat; nth: number }) => TarokerState
  /** It has something to ask at the end of a round, in `late`, while everyone still has their cards. */
  asksAtEnd?: true
  /** The round is over and there will be another. `lowest` are the players with the least points. */
  roundEnds?: (state: TarokerState, seat: Seat, lowest: Seat[]) => TarokerState

  // ---- card powers
  /** Every way its player could use it right now. */
  options?: (view: TarokerView, work: Work) => PowerUse[]
  /** What its player gets for using it like this, if it says so. */
  gives?: (view: TarokerView, use: PowerUse) => Gives
  use?: (state: TarokerState, seat: Seat, use: PowerUse) => TarokerState
}
