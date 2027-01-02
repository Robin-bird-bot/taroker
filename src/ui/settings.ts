import { useSyncExternalStore } from 'react'
import { own } from './profile/here'

/** The choices for each setting that has a few to pick from. */
export const CHOICES = {
  effects: ['full', 'calm', 'off'],
  speed: ['slow', 'normal', 'fast'],
  logView: ['all', 'fights'],
  planets: ['turning', 'still'],
  botTalk: ['off', 'pictures', 'both'],
  friendsOnline: ['off', 'game'],
  skyShows: ['normal', 'low', 'super low', 'none'],
} as const

export interface Settings {
  showCardText: boolean
  /** How loud the music and the sounds are, from 0 to 100. */
  music: number
  sound: number
  /** For playing next to each other: whatever only you should know sounds like everything else of its kind, or makes no sound. */
  privateSounds: boolean
  /** full: everything. calm: fewer particles, no shaking, flashes or rays. off: results appear at once. */
  effects: (typeof CHOICES.effects)[number]
  speed: (typeof CHOICES.speed)[number]
  /** Whether computer players say something now and then, in pictures or with a few words. */
  botTalk: (typeof CHOICES.botTalk)[number]
  /** What happens when a friend comes online. */
  friendsOnline: (typeof CHOICES.friendsOnline)[number]
  /** How big the raised fan is. 1 is normal. Each screen shape has its own limit. */
  fanSize: number
  /** The raised hand lies in straight rows, where no card covers another, and not in a fan. */
  straight: boolean
  /** How Warot's log was last read: everything or only the fights, and in pictures or in simple words. */
  logView: (typeof CHOICES.logView)[number]
  simpleLog: boolean
  /** The planets on the table: balls that turn, or Wyatt's flat pictures. */
  planets: (typeof CHOICES.planets)[number]
  /** How strongly the Constellation shows on Taroker's table, and how solid the hands on it are, from 0.15 to 1. */
  skyShows: (typeof CHOICES.skyShows)[number]
  solidHands: number
  /** Which look is used. Only one of each exists so far, so there is no screen for these yet. */
  tarotStyle: string
  deckTheme: string
}

export const DEFAULTS: Settings = {
  showCardText: true, music: 50, sound: 60, privateSounds: false, effects: 'full', speed: 'normal', botTalk: 'both', friendsOnline: 'game', fanSize: 1, straight: false, logView: 'all', simpleLog: false, planets: 'turning', skyShows: 'normal', solidHands: 1, tarotStyle: 'pixel', deckTheme: 'pixel',
}
const KEY = own('taroker.settings')

/** Reads saved settings, ignoring anything missing or damaged. */
export function parseSettings(saved: string | null): Settings {
  try {
    const data: unknown = JSON.parse(saved ?? '{}')
    const from = { ...(data && typeof data === 'object' ? data : {}) } as Record<string, unknown>
    // Before phase 10b sounds had four steps.
    from.sound = { off: 0, low: 25, normal: 60, loud: 100 }[String(from.sound)] ?? from.sound
    for (const loud of ['music', 'sound']) if (!(Number(from[loud]) >= 0 && Number(from[loud]) <= 100)) delete from[loud]
    const keep = Object.entries(DEFAULTS).map(([key, value]) => {
      const choices: readonly unknown[] | undefined = CHOICES[key as keyof typeof CHOICES]
      const fits = choices ? choices.includes(from[key]) : typeof from[key] === typeof value
      return [key, fits ? from[key] : value]
    })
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
/** For code that is not a component. */
export const settings = () => current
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

/** Tells whenever a setting has changed. Gives a way to stop that. */
export const onSettings = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useSettings = () => useSyncExternalStore(onSettings, () => current, () => current)
