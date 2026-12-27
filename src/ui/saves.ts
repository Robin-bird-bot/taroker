import { useSyncExternalStore } from 'react'
import type { Game } from '../data'

/*
 * The game in progress, kept on the device after every move. Some browsers block storage in private windows. The
 * game is then simply forgotten when the page is closed.
 */

const keyOf = (game: Game) => `taroker.game.${game}`

/** Games whose save could not be used, so that the menu can say so once. */
let dropped: Game[] = []
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const droppedSaves = () => dropped
export const useDroppedSaves = () => useSyncExternalStore(subscribe, droppedSaves, droppedSaves)
export function forgetDropped() {
  if (dropped.length === 0) return
  dropped = []
  tell()
}

/** Raise a game's `version` whenever its saved shape changes. Older saves are then dropped rather than misread. */
export function writeSave(game: Game, version: number, data: unknown) {
  try {
    localStorage.setItem(keyOf(game), JSON.stringify({ version, data }))
  } catch {
    // Not saved. The game goes on until the page is closed.
  }
}
export function clearSave(game: Game) {
  try {
    localStorage.removeItem(keyOf(game))
  } catch {
    // Nothing was saved either.
  }
}

/** What was saved, or null. `check` throws if it cannot be played on from. A save that no longer fits is dropped. */
export function readSave<Data>(game: Game, version: number, check: (data: Data) => void): Data | null {
  let text: string | null = null
  try {
    text = localStorage.getItem(keyOf(game))
  } catch {
    return null
  }
  if (text === null) return null
  try {
    const saved = JSON.parse(text) as { version: unknown; data: Data }
    if (saved.version !== version) throw new Error('Saved by another version')
    check(saved.data)
    return saved.data
  } catch {
    clearSave(game)
    dropped = [...dropped, game]
    return null
  }
}
