import { useSyncExternalStore } from 'react'
import { MAX_PLAYERS, MIN_PLAYERS } from '../../../games/taroker/rules'
import { settingsProblem, STANDARD, type GameSettings } from '../../../games/taroker/settings'

/*
 * What was chosen on the setup screen. It is remembered on this device, and a game that is going on keeps what it
 * began with.
 */

export interface Chosen {
  /** How many play, with you. */
  seats: number
  settings: GameSettings
}
export const NORMAL: Chosen = { seats: MAX_PLAYERS, settings: STANDARD }
const KEY = 'taroker.setup'

/** Reads what was remembered. Anything that is missing, damaged or no longer allowed is as normal. */
export function parseChosen(saved: string | null): Chosen {
  try {
    const from = JSON.parse(saved ?? '{}') as Partial<Chosen> | null
    let settings = STANDARD
    for (const name of Object.keys(STANDARD) as (keyof GameSettings)[]) {
      const value = from?.settings?.[name]
      if (value === undefined || value === null) continue
      const changed = { ...settings, [name]: value }
      if (!problemWith(changed)) settings = changed
    }
    const seats = from?.seats
    return { seats: typeof seats === 'number' && Number.isInteger(seats) && seats >= MIN_PLAYERS && seats <= MAX_PLAYERS ? seats : NORMAL.seats, settings }
  } catch {
    return NORMAL
  }
}
function problemWith(settings: GameSettings) {
  try {
    return settingsProblem(settings)
  } catch {
    return 'Not settings at all'
  }
}

// Some browsers block storage in private windows. The choices are then simply forgotten when the page is closed.
function read(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}
let current = parseChosen(read())
const listeners = new Set<() => void>()
const set = (next: Chosen) => {
  current = next
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // Not saved. The choices still apply until the page is closed.
  }
  listeners.forEach((listener) => listener())
}

export const chosen = () => current
export const chooseSeats = (seats: number) => {
  if (seats >= MIN_PLAYERS && seats <= MAX_PLAYERS) set({ ...current, seats })
  return current.seats === seats
}
/** Changes something, unless a game cannot be played like that. Says whether it did. */
export function choose(change: Partial<GameSettings>): boolean {
  const settings = { ...current.settings, ...change }
  if (settingsProblem(settings)) return false
  set({ ...current, settings })
  return true
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useChosen = () => useSyncExternalStore(subscribe, chosen, chosen)
