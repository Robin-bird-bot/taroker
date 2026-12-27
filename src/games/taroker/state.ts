import type { Rank } from '../../engine/cards'
import type { Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import type { TableCard } from './cards'
import type { ConstellationId } from './constellations'
import type { Arrangement, HandId } from './hands'
import type { HandScore } from './scoring'

/** The 22, in number order. What each does is in `tarots.ts`. */
export const TAROT_IDS = [
  'fool', 'magician', 'high-priestess', 'empress', 'emperor', 'hierophant', 'lovers', 'chariot', 'strength', 'hermit', 'wheel-of-fortune',
  'justice', 'hanged-man', 'death', 'temperance', 'devil', 'tower', 'star', 'moon', 'sun', 'judgement', 'world',
] as const
export type TarotId = (typeof TAROT_IDS)[number]

export const HAND_SIZE = 7
export const HANDS_PER_ROUND = 3
export const DISCARDS_PER_ROUND = 2
export const WINS_NEEDED = 3
export const FIRST_TAROTS = 3
export const TAROTS_PER_ROUND = 1

/** A Tarot lying on a hand. */
export interface Attached {
  tarot: TarotId
  /** Who played it. */
  by: Seat
  /** The Devil's burning face cards. They are not part of the poker hand. */
  cards: TableCard[]
  /** When it was played. Later is higher, for the whole game. */
  at: number
}
/** A hand on the table. Its score is always worked out fresh, because later cards can change it. */
export interface PlayedHand extends Arrangement {
  tarots: Attached[]
}

export interface Player {
  name: string
  /** Rounds won. */
  wins: number
  /** The Constellations of those rounds, oldest first. */
  constellations: ConstellationId[]
  hand: TableCard[]
  draw: TableCard[]
  /** Cards discarded this round, newest last. Cards played this round are in `played`. */
  discards: TableCard[]
  played: PlayedHand[]
  handsLeft: number
  /** Discard turns left. One turn discards any number of cards. */
  discardsLeft: number
  /** Cards to draw on top of a normal hand when their next turn starts. */
  extraDraws: number
  /** The Tarots they hold. */
  tarots: TarotId[]
  tarotDeck: TarotId[]
  /** Tarots used this round. They go back in the deck when it ends. */
  usedTarots: TarotId[]
}

/** A choice a Tarot is waiting for. The game stops until `seat` answers. */
export type Pending =
  /** Some cards from the top of `from`'s draw pile. Keep exactly one of them, or discard any number. */
  | { type: 'cards'; tarot: TarotId; seat: Seat; from: Seat; count: number; pick: 'keep-one' | 'discard-any' }
  /** A rank the player holds. */
  | { type: 'rank'; tarot: TarotId; seat: Seat }

/** A hand on the table, with its score as it is now. */
export type TableHand = HandScore & { tarots: Attached[] }

export type LogEntry =
  | { type: 'round'; round: number; constellation: ConstellationId }
  | { type: 'play'; round: number; seat: Seat; hand: TableHand }
  | { type: 'discard'; round: number; seat: Seat; cards: TableCard[] }
  /** `on` is the hand it landed on, and how much that hand gained or lost. `at` is the player it was aimed at. */
  | { type: 'tarot'; round: number; seat: Seat; tarot: TarotId; on?: { seat: Seat; hand: HandId; change: number }; at?: Seat }
  /** What someone picked. `cards` is how many cards moved because of it. */
  | { type: 'chose'; round: number; seat: Seat; tarot: TarotId; rank?: Rank; cards: number; at?: Seat }
  | { type: 'roundEnd'; round: number; winners: Seat[] }

export interface TarokerState {
  seed: Seed
  players: Player[]
  dealer: Seat
  round: number
  /** 0 in a normal round. Counts up through the extra hands that settle a tied game. */
  tiebreak: number
  /** Who is in this round: everyone, or just the tied players in a tiebreak. */
  inRound: Seat[]
  phase: 'playing' | 'roundEnd' | 'gameOver'
  turn: Seat
  /** Something a Tarot is waiting for the player to pick. */
  pending: Pending | null
  /** The one that affects everyone this round. */
  constellation: ConstellationId
  constellationDeck: ConstellationId[]
  /** Who won the round that just ended. Everyone who tied. */
  winners: Seat[]
  champion: Seat | null
  /** Everything that has happened, in order. */
  log: LogEntry[]
}

/** The state with one player changed. */
export const withPlayer = (state: TarokerState, seat: Seat, change: (player: Player) => Partial<Player>): TarokerState => ({
  ...state,
  players: state.players.map((player, i) => (i === seat ? { ...player, ...change(player) } : player)),
})
