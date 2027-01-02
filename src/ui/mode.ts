import { useSyncExternalStore } from 'react'
import { GAMES, type Game } from '../data'
import { read, write } from './table/people'

/*
 * Basic, where everyone has the same cards, or Decks, where everyone brings their own. What was chosen last is remembered for
 * each game. A table with others has a mode of its own, which never changes.
 */

export type Mode = 'basic' | 'decks'
const KEY = 'taroker.modes'
const chosen: Record<Game, Mode> = (() => {
  let saved: Partial<Record<Game, unknown>> | null = null
  try {
    saved = JSON.parse(read(KEY) ?? 'null')
  } catch {
    // Damaged. Then it is Basic.
  }
  return Object.fromEntries(GAMES.map((game) => [game, saved?.[game] === 'decks' ? 'decks' : 'basic'])) as Record<Game, Mode>
})()
let room: Mode | null = null
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const modeOf = (game: Game): Mode => room ?? chosen[game]
export const useMode = (game: Game) => useSyncExternalStore(subscribe, () => modeOf(game), () => modeOf(game))
export function chooseMode(game: Game, mode: Mode) {
  chosen[game] = mode
  write(KEY, chosen)
  tell()
}
/** The mode of the table this device is at. Null: it is at none any more. */
export function modeHere(mode: Mode | null) {
  room = mode
  tell()
}
