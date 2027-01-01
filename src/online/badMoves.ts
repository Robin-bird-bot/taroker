import type { Game } from '../data'
import type { Seat } from '../engine/turns'
import type { SentAction } from './games'

/*
 * "Bad move": somebody who tests the game points at a move of a computer player and writes what was wrong with it. For that
 * the last of their moves are kept, each with the whole position it was made in, so that exactly this can be played again
 * later, also when a rule has changed in the meantime. Plain data and plain code: used by a room and by a device.
 */

/** A move of a computer player, and everything that belongs to it. */
export interface Kept {
  id: number
  seat: Seat
  /** What the log of its round said about it: from here to there. */
  from: number
  to: number
  /** Before the move. */
  state: unknown
  memory: unknown
  action: SentAction
}
/** What a device is told about one of them: nothing that it cannot see. */
export type KeptMove = Pick<Kept, 'id' | 'seat' | 'from' | 'to'>

/** What is sent in. */
export interface BadMove {
  game: Game
  /** The version of the app. */
  version: string
  /** When, as text. */
  at: string
  words: string
  seat: Seat
  action: SentAction
  /** What it thought best then, the best first, and what each of these was worth to it. */
  best: { action: SentAction; worth: number }[]
  memory: unknown
  state: unknown
}

export const MOST_KEPT = 6
export const LONGEST_WORDS = 500
/** In letters, for all of them together. A tournament for eight is large. */
const LARGEST = 1_000_000

/** The last few, as long as they are not too large. */
export function keep(list: Kept[], one: Omit<Kept, 'id'>): Kept[] {
  const all = [...list, { ...one, id: (list.at(-1)?.id ?? 0) + 1 }].slice(-MOST_KEPT)
  while (all.length > 1 && JSON.stringify(all).length > LARGEST) all.shift()
  return all
}

/** The same thing without anybody's name. */
export function nameless<T>(value: T): T {
  let count = 0
  const names = new Map<string, string>()
  return JSON.parse(JSON.stringify(value), (key, one) => {
    if (key !== 'name' || typeof one !== 'string') return one
    if (!names.has(one)) names.set(one, `Player ${++count}`)
    return names.get(one)
  }) as T
}

export const readWords = (words: unknown): string => (typeof words === 'string' ? words.trim().slice(0, LONGEST_WORDS) : '')
export const badMove = (game: Game, { seat, state, memory, action }: Kept, best: BadMove['best'], words: unknown, version: string, at: string): BadMove =>
  nameless({ game, version, at, words: readWords(words), seat, action, best, memory, state })

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
/** Whether this can be one. Anybody can send anything. */
export function readBadMove(from: unknown): BadMove | null {
  if (!isObject(from)) return null
  const { game, version, at, seat, action, best, memory, state } = from
  if (game !== 'taroker' && game !== 'warot') return null
  if (typeof version !== 'string' || version.length > 60 || typeof at !== 'string' || at.length > 30) return null
  if (!Number.isInteger(seat) || !isObject(action) || !Array.isArray(best) || best.length > 5 || !isObject(memory) || !isObject(state)) return null
  return nameless({ game, version, at, words: readWords(from.words), seat: seat as Seat, action: action as unknown as SentAction, best: best as BadMove['best'], memory, state })
}
