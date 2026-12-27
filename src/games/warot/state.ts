import type { PlayingCard } from '../../engine/cards'
import type { Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import type { Held } from './cards'

export const DECK_SIZE = 30
export const HAND_SIZE = 7
/** The three lanes everyone has. Special cards will add one at each end in a later phase. */
export const LANES = ['left', 'middle', 'right'] as const
/** A lane's place in `LANES`. */
export type Lane = number

/** A card in play. Its owner always knows what it is. The other player only does while it is face up. */
export interface InPlay extends Held {
  faceUp: boolean
}

export interface Player {
  name: string
  /** The draw pile, top first. */
  deck: Held[]
  hand: Held[]
  lanes: (InPlay | null)[]
  /** Cards lost for good, newest last. Everyone can see them. */
  lost: Held[]
}

/** A card shown to someone for a moment, and whether it was destroyed. */
export interface Shown {
  seat: Seat
  lane: Lane
  card: PlayingCard
  lost: boolean
}

export interface Fight {
  seat: Seat
  lane: Lane
  target: Lane
}

/** Something the game is waiting for. Bots answer the same way people do. */
export type Pending =
  /** The loser of a round picks who goes first in the next. */
  | { type: 'first'; seat: Seat }
  /** Same rank and colour: the attacker picks whether both cards stay or both die. Both can see them meanwhile. */
  | { type: 'tie'; seat: Seat; fight: Fight; shown: Shown[] }
  /** Cards are being shown. They turn back over once everyone in `seats` has seen them. */
  | { type: 'look'; seats: Seat[]; why: 'fight' | 'ability'; fight?: Fight; shown: Shown[] }

/** What happened, in words both players may read. A card is only named once it is lost. */
export type LogEntry =
  | { type: 'round'; round: number; first: Seat }
  | { type: 'draw'; seat: Seat }
  | { type: 'play'; seat: Seat; lane: Lane }
  | { type: 'attack'; seat: Seat; lane: Lane; target: Lane; tie?: 'stay' | 'die'; lost: { seat: Seat; card: PlayingCard }[] }
  | { type: 'ability'; seat: Seat; lane: Lane; ability: string; lost?: PlayingCard }
  | { type: 'roundEnd'; round: number; winner: Seat | null }

export interface WarotState {
  seed: Seed
  players: Player[]
  round: number
  /** choosing: the loser picks who goes first. placing: both put down their opening cards. */
  phase: 'choosing' | 'placing' | 'playing' | 'roundEnd' | 'gameOver'
  /** How many opening cards each player puts down: 3, or all they have if that is fewer. */
  opening: number[]
  turn: Seat
  /** Turns taken in the whole game. */
  turns: number
  pending: Pending | null
  /** Who won the round that just ended. Null if both lost their last card together. */
  winner: Seat | null
  /** Who won the game. Null while it goes on, and if it was a draw. */
  champion: Seat | null
  log: LogEntry[]
}

export const other = (seat: Seat): Seat => 1 - seat
export const inPlay = (player: Player) => player.lanes.filter((card) => card !== null)

/** A copy of the state with one player changed. */
export const withPlayer = (state: WarotState, seat: Seat, change: Partial<Player>): WarotState => ({
  ...state,
  players: state.players.map((player, i) => (i === seat ? { ...player, ...change } : player)),
})

/** Puts a card in a lane, or empties it. */
export const withLane = (state: WarotState, seat: Seat, lane: Lane, card: InPlay | null): WarotState =>
  withPlayer(state, seat, { lanes: state.players[seat].lanes.map((old, i) => (i === lane ? card : old)) })

/** Destroys a card in play: it goes on top of its owner's lost cards. */
export function lose(state: WarotState, seat: Seat, lane: Lane): WarotState {
  const card = state.players[seat].lanes[lane]
  if (!card) return state
  const { key, card: face } = card
  return withPlayer(withLane(state, seat, lane, null), seat, { lost: [...state.players[seat].lost, { key, card: face }] })
}
