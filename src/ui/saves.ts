import { useSyncExternalStore } from 'react'
import type { Game } from '../data'
import { own } from './profile/here'

/*
 * The game in progress, kept on the device after every move. Some browsers block storage in private windows. The
 * game is then simply forgotten when the page is closed.
 */

/** A tournament of Warot against computer players is kept in a place of its own. */
type Slot = Game | 'tournament'
const keyOf = (slot: Slot) => own(`taroker.game.${slot}`)

/** Games whose save could not be used, so that the menu can say so once. */
let dropped: Slot[] = []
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
export function writeSave(slot: Slot, version: number, data: unknown) {
  try {
    localStorage.setItem(keyOf(slot), JSON.stringify({ version, data }))
  } catch {
    // Not saved. The game goes on until the page is closed.
  }
}
export function clearSave(slot: Slot) {
  try {
    localStorage.removeItem(keyOf(slot))
  } catch {
    // Nothing was saved either.
  }
}

/** What was saved, or null. `check` throws if it cannot be played on from. A save that no longer fits is dropped. */
export function readSave<Data>(slot: Slot, version: number, check: (data: Data) => void): Data | null {
  let text: string | null = null
  try {
    text = localStorage.getItem(keyOf(slot))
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
    clearSave(slot)
    dropped = [...dropped, slot]
    return null
  }
}
