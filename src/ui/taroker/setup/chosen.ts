import { useSyncExternalStore } from 'react'
import { own } from '../../profile/here'
import { MAX_PLAYERS, MIN_PLAYERS } from '../../../games/taroker/rules'
import { readSettings, settingsProblem, STANDARD, type GameSettings } from '../../../games/taroker/settings'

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
const KEY = own('taroker.setup')

/** Reads what was remembered. Anything that is missing, damaged or no longer allowed is as normal. */
export function parseChosen(saved: string | null): Chosen {
  try {
    const from = JSON.parse(saved ?? '{}') as Partial<Chosen> | null
    const seats = from?.seats
    return { seats: typeof seats === 'number' && Number.isInteger(seats) && seats >= MIN_PLAYERS && seats <= MAX_PLAYERS ? seats : NORMAL.seats, settings: readSettings(from?.settings) }
  } catch {
    return NORMAL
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
/** In a room everyone sees the settings of the room. Only its host has `onChange`. */
interface InRoom {
  settings: GameSettings
  onChange: ((settings: GameSettings) => void) | null
}
let room: { chosen: Chosen; onChange: InRoom['onChange'] } | null = null
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())
export function chooseFor(next: InRoom | null) {
  room = next && { chosen: { seats: NORMAL.seats, settings: next.settings }, onChange: next.onChange }
  tell()
}
const set = (next: Chosen) => {
  current = next
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // Not saved. The choices still apply until the page is closed.
  }
  tell()
}

export const chosen = () => room?.chosen ?? current
export const chooseSeats = (seats: number) => {
  if (seats >= MIN_PLAYERS && seats <= MAX_PLAYERS) set({ ...current, seats })
  return current.seats === seats
}
/** Changes something, unless a game cannot be played like that. Says whether it did. */
export function choose(change: Partial<GameSettings>): boolean {
  if (room && !room.onChange) return false
  const settings = { ...chosen().settings, ...change }
  if (settingsProblem(settings)) return false
  if (room) {
    room.chosen = { ...room.chosen, settings }
    room.onChange!(settings)
  }
  // What a host chooses is remembered for the next time as well.
  set({ ...current, settings })
  return true
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useChosen = () => useSyncExternalStore(subscribe, chosen, chosen)
