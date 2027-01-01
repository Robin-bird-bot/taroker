import { useSyncExternalStore } from 'react'
import { isReady, NORMAL, readSettings, SETTING_KEYS, type WarotSettings } from '../../../games/warot/settings'
import { read, write } from '../../table/people'

/*
 * What was chosen for the next game of Warot. It is remembered on this device, and a game that is going on keeps what it
 * began with.
 */

const KEY = 'taroker.warot-setup'

/** Reads what was remembered. Anything that is missing, damaged or no longer allowed is as normal. */
export function parseChosen(saved: string | null): WarotSettings {
  try {
    return readSettings(JSON.parse(saved ?? '{}'))
  } catch {
    return NORMAL
  }
}
/** What is still being built was never chosen, so it is not remembered as switched off. */
export const textOf = (settings: WarotSettings) => JSON.stringify({ ...settings, ...Object.fromEntries(SETTING_KEYS.filter((key) => !isReady(key)).map((key) => [key, undefined])) })

let current = parseChosen(read(KEY))
/** In a room everyone sees the settings of the room. Only its host has `onChange`. */
interface InRoom {
  settings: WarotSettings
  onChange: ((settings: WarotSettings) => void) | null
}
let room: InRoom | null = null
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())
export function chooseFor(next: InRoom | null) {
  room = next
  tell()
}

export const chosen = () => room?.settings ?? current
/** Changes something, unless a game cannot be played like that. Says whether it did. */
export function choose(change: Partial<WarotSettings>): boolean {
  if (room && !room.onChange) return false
  const before = chosen()
  const wanted = { ...before, ...change }
  const settings = readSettings(wanted)
  // Whatever is outside the limits comes back as it usually is.
  if (SETTING_KEYS.some((key) => isReady(key) && settings[key] !== wanted[key])) return false
  // What a host chooses is remembered for the next time as well.
  current = settings
  write(KEY, textOf(settings))
  if (room) {
    room = { ...room, settings }
    room.onChange!(settings)
  }
  tell()
  return true
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useChosen = () => useSyncExternalStore(subscribe, chosen, chosen)
