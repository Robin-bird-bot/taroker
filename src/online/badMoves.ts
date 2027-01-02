import type { Game } from '../data'
import type { Seat } from '../engine/turns'
import type { SentAction } from './games'

/*
 * A bad move of a computer player, as somebody pointed it out with the red flag: with the whole position it was made in, so that
 * exactly this can be played again later, also when a rule has changed in the meantime. `npm run reports` writes one file for
 * each into `docs/bots/bad-moves/`, and the tests play them again.
 */

/** What is in such a file. */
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

export const LONGEST_WORDS = 1000

/** The same thing without anybody's name. */
export function nameless<T>(value: T): T {
  const names = new Map<string, string>()
  const copy = JSON.parse(JSON.stringify(value), (key, one: unknown) => {
    if ((key === 'players' || key === 'entrants') && Array.isArray(one)) for (const each of one) if (typeof each?.name === 'string' && !names.has(each.name)) names.set(each.name, `Player ${names.size + 1}`)
    return one
  }) as T
  // A hand has a name as well, and keeps it.
  return JSON.parse(JSON.stringify(copy), (key, one: unknown) => (key === 'name' && names.get(one as string)) || one) as T
}

export const readWords = (words: unknown): string => (typeof words === 'string' ? words.trim().slice(0, LONGEST_WORDS) : '')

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
