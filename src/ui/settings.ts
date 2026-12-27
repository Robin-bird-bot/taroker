import { useSyncExternalStore } from 'react'

export interface Settings {
  showCardText: boolean
  /** Which look is used. Only one of each exists so far, so there is no screen for these yet. */
  tarotStyle: string
  deckTheme: string
}

export const DEFAULTS: Settings = { showCardText: true, tarotStyle: 'pixel', deckTheme: 'pixel' }
const KEY = 'taroker.settings'

/** Reads saved settings, ignoring anything missing or damaged. */
export function parseSettings(saved: string | null): Settings {
  try {
    const data: unknown = JSON.parse(saved ?? '{}')
    const from = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>
    const keep = Object.entries(DEFAULTS).map(([key, value]) => [
      key,
      typeof from[key] === typeof value ? from[key] : value,
    ])
    return Object.fromEntries(keep) as Settings
  } catch {
    return DEFAULTS
  }
}

// Some browsers block storage in private windows. The game then simply forgets settings when closed.
function read(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

let current = parseSettings(read())
const listeners = new Set<() => void>()

export function updateSettings(change: Partial<Settings>) {
  current = { ...current, ...change }
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // Not saved. The change still applies until the page is closed.
  }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useSettings = () => useSyncExternalStore(subscribe, () => current, () => current)
