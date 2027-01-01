import type { PlayingCard, Rank, Suit, SuitedCard } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import type { CardFacts, TableCard } from '../cards'
import type { HandId, Reading } from '../hands'
import type { PowerUse } from '../rituals/effect'
import type { TarokerState } from '../state'
import type { TarokerView } from '../view'

/** What a Constellation can ask about the round and about a hand's player, besides the cards of the hand. */
export interface Around {
  /** The number that was rolled for this round. */
  roll: number
  /** The victories the player has. */
  wins: number
  /** The first card of each of their other High Cards. */
  highCards: CardFacts[]
  /** Every rank in the hands they have played. */
  ranks: Rank[]
  /** The first kind of hand they played this round. */
  kind: HandId | null
}
export const NOTHING_AROUND: Around = { roll: 0, wins: 0, highCards: [], ranks: [], kind: null }

/**
 * What a Constellation does while its round lasts, as pieces that join in at certain moments. Each uses only the
 * pieces it needs. Cards are given as what they count as: a Joker is the card it stands for.
 */
export interface ConstellationEffect {
  // ---- what cards and hands are worth
  /** What a card is worth instead of its own value. Undefined leaves it alone. */
  worth?: (card: CardFacts, hand: CardFacts[], around: Around) => number | undefined
  /** It may make a card, and so a hand, worth less than nothing. */
  below?: true
  /** What a card gains or loses, whatever hand it is in. */
  add?: (card: CardFacts) => number
  /** What it gains or loses because of the hand it is in, or of the player's other hands. */
  addIn?: (card: CardFacts, hand: CardFacts[], around: Around) => number
  /** What a whole hand gains. */
  hand?: (hand: HandId, cards: CardFacts[], around: Around) => number
  /** How many times over the cards and the bonus of a hand count. Potions, Tarots and Rituals come after that. */
  times?: (hand: HandId, cards: CardFacts[]) => number
  /** What each card gains in the last hand a player plays in the round. */
  lastHand?: number
  /** Everything Tarots add to a score counts this many times. */
  tarotsTimes?: number
  /** Which cards do something for a whole hand, or hands of few suits do. For finding good hands among very many cards. */
  special?: Rank[]
  fewSuits?: true

  // ---- which hands there are
  reading?: Reading
  /** Only cards of these suits may be played, and Jokers. */
  onlySuits?: Suit[]
  /** Whether this hand may be played. */
  allows?: (hand: HandId, cards: CardFacts[], around: Around) => boolean

  // ---- the numbers of the round
  /** Hands, discards and cards to hold, instead of what the game was set up with. */
  plays?: number
  discards?: number
  holds?: number
  /** And on top of that. */
  extraPlays?: number
  extraCards?: number
  /** More or fewer cards to hold for one player. */
  slots?: (around: Pick<Around, 'wins'>) => number
  /** Places a hand gains after every turn, until the round ends. */
  grows?: number
  /** Tarots everyone draws at the start of the round. */
  extraTarots?: number
  noTarots?: true
  /** Rituals do nothing this round, and nobody chooses any. */
  noRituals?: true
  /** A number from 1 to this is rolled for the round. */
  rolls?: number

  // ---- the deck, and drawing from it
  /** Turns every card of the deck into another one, until the round ends. */
  turnsDeck?: (card: SuitedCard) => PlayingCard
  /** How many more cards someone sees who draws this many. As many have to go again. */
  sees?: (count: number) => number
  /** Used Tarots come back to the hand when the round is over. With a number also after every hand their player plays, each of them so often in a round, but then no Fools. */
  tarotsBack?: 'round' | number

  // ---- moments
  turnStarts?: (state: TarokerState, seat: Seat) => TarokerState
  /** A hand has been played, by itself or as part of a turn. */
  handPlayed?: (state: TarokerState, seat: Seat, hand: HandId, cards: CardFacts[]) => TarokerState
  /** This kind of hand does not use a play turn, and after drawing back up the turn goes on. */
  goesOn?: (hand: HandId) => boolean
  /** No hand uses a play turn. When someone has this many points, everyone else gets one more turn. */
  race?: number
  /** Before drawing back up at the end of a turn. */
  turnEnds?: (state: TarokerState, seat: Seat) => TarokerState
  /** Somebody used a discard turn. */
  thrown?: (state: TarokerState, seat: Seat, cards: TableCard[]) => TarokerState
  /** What was asked of this player has been answered. */
  chosen?: (state: TarokerState, asked: { seat: Seat }, picks: string[]) => TarokerState

  // ---- a power that everyone has
  options?: (view: TarokerView) => PowerUse[]
  use?: (state: TarokerState, seat: Seat, use: PowerUse) => TarokerState

  // ---- the end of the round
  /** Has a say once the last hand has been played. */
  judges?: (state: TarokerState, seat: Seat) => TarokerState
  /** Whoever is closest to this wins, not whoever has the most. */
  target?: number
  nobodyWins?: true
  /** How many victories winning gives, if not one. */
  victories?: number
  /** Everyone with fewer points than this loses a victory, whoever won. */
  toll?: number
  /** What comes after it is clear who won. */
  roundEnds?: (state: TarokerState, scores: number[]) => TarokerState
}
