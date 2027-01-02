import type { Game } from '../data'
import type { Seat } from '../engine/turns'
import { ONLINE, type SentAction } from './games'

/*
 * How a game came to be where it is: how it began, and every move since. From that any moment of it can be played again,
 * so that whoever reads a report can see what the player saw. Plain data and plain code: used by a room and by a device.
 */

export interface History {
  /** The first position. The seed and the settings are in it. */
  start: unknown
  moves: SentAction[]
  /** The last things computer players did, the newest at the end. */
  lately: BotMove[]
}
/** Something a computer player did. It can be several moves at once. */
export interface BotMove {
  /** How many moves had been made before it, which is also its number. */
  id: number
  count: number
  seat: Seat
  /** What the log of its round said about it: from here to there. */
  from: number
  to: number
  /** What it remembered before. */
  memory: unknown
}
/** What a device is told about one of them: nothing that it cannot see. */
export type KeptMove = Pick<BotMove, 'id' | 'seat' | 'from' | 'to'>

export const MOST_LATELY = 6

export const began = (start: unknown): History => ({ start, moves: [], lately: [] })
/** `bot`: a computer player did this. */
export function moved(history: History, moves: SentAction[], bot?: Omit<BotMove, 'id' | 'count'>): History {
  if (moves.length === 0) return history
  const before = history.moves
  // Whoever sorts their hand again and again has sorted it once.
  const isAgain = isSorting(before.at(-1)) && isSorting(moves[0]) && before.at(-1)!.seat === moves[0].seat
  const kept = isAgain ? before.slice(0, -1) : before
  return {
    ...history,
    moves: [...kept, ...moves],
    lately: bot ? [...history.lately, { id: kept.length, count: moves.length, ...bot }].slice(-MOST_LATELY) : history.lately,
  }
}
const isSorting = (move: SentAction | undefined) => move?.type === 'arrange'
export const keptMove = ({ id, seat, from, to }: BotMove): KeptMove => ({ id, seat, from, to })

/** The position after so many moves, or after all of them. Null if a rule has changed since and they cannot be made any more. */
export function stateAt(game: Game, { start, moves }: Pick<History, 'start' | 'moves'>, count = moves.length): unknown | null {
  let state = start
  for (const move of moves.slice(0, count)) {
    const result = ONLINE[game].apply(state, move)
    if (!result.ok) return null
    state = result.state
  }
  return state
}
