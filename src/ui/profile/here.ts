import { useSyncExternalStore } from 'react'
import type { Person } from '../../engine/people'
import type { Mine } from '../../profile/signing'

/*
 * Which profiles this device has, up to three, and which of them is playing in this window. Everything else that is kept on the
 * device belongs to one of them, under names of its own: what was there before A 1.0 keeps the names it has. Nothing in here
 * opens a profile. That is a cookie which no script can read. docs/PROFILES.md
 */

export interface Place {
  id: string
  username: string | null
  isAlwaysAsked: boolean
  /** How they look, as the server last knew. The one who is playing knows it better. */
  face: Person | null
  /** They were asked for a username once, and said later. */
  wasAsked?: true
  /** Signed out, because there is a new passcode. */
  isOut?: true
}
interface Here {
  /** Who played last. */
  at: string
  /** Whose things have the plain names. */
  home: string
  list: Place[]
}

const WHO = 'taroker.who'
const AT = 'taroker.at'
const anyId = () => [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => 'abcdefghijklmnopqrstuvwxyz012345'[byte % 32]).join('')

export function readText(storage: 'localStorage' | 'sessionStorage', key: string): string | null {
  try {
    return globalThis[storage]?.getItem(key) ?? null
  } catch {
    return null
  }
}
export function writeText(storage: 'localStorage' | 'sessionStorage', key: string, value: string | null) {
  try {
    if (value === null) globalThis[storage]?.removeItem(key)
    else globalThis[storage]?.setItem(key, value)
  } catch {
    // Not kept. It still counts until the page is closed.
  }
}
const parsed = (text: string | null): unknown => {
  try {
    return JSON.parse(text ?? 'null')
  } catch {
    return null
  }
}
function load(): Here | null {
  const { at, home, list } = (parsed(readText('localStorage', WHO)) ?? {}) as Partial<Here>
  return typeof at === 'string' && typeof home === 'string' && Array.isArray(list) ? { at, home, list: list.filter((each) => typeof each?.id === 'string') } : null
}
function begin(): Here {
  const stored = load()
  const before = (parsed(readText('localStorage', 'taroker.profile')) as { id?: unknown } | null)?.id
  // Two windows that opened at the same moment can each have made up a number. What is kept belongs to this one.
  const isOther = stored && typeof before === 'string' && before !== stored.home
  const known = isOther ? { ...stored, home: before, at: stored.at === stored.home ? before : stored.at } : stored
  // Another window may have somebody else in it.
  const tab = readText('sessionStorage', AT)
  if (known) return tab && known.list.some(({ id }) => id === tab) ? { ...known, at: tab } : known
  const id = typeof before === 'string' ? before : anyId()
  return { at: id, home: id, list: [] }
}

let here = begin()
const listeners = new Set<() => void>()
export const onPlaces = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
/** Another window may have changed the list since. Who plays there stays as it is, unless this is where somebody is chosen. */
function change(how: (list: Place[]) => Partial<Here>) {
  const stored = load()
  const next = how(stored?.list ?? here.list)
  writeText('localStorage', WHO, JSON.stringify({ ...here, ...stored, ...next }))
  here = { home: stored?.home ?? here.home, list: stored?.list ?? here.list, at: here.at, ...next }
  writeText('sessionStorage', AT, here.at)
  tell()
}
const tell = () => listeners.forEach((listener) => listener())
if (typeof window !== 'undefined')
  window.addEventListener('storage', ({ key }) => {
    const stored = key === WHO ? load() : null
    if (!stored) return
    here = { ...stored, at: here.at }
    tell()
  })

/** The one whose things are loaded in this window. */
export const me = () => here.at
/** The name under which something of this profile is kept. */
const nameFor = (id: string, key: string) => (id === here.home ? key : key.replace(/^taroker\./, `taroker.${id.slice(0, 8)}.`))
export const own = (key: string) => nameFor(here.at, key)

export const places = () => here.list
export const usePlaces = () => useSyncExternalStore(onPlaces, places, places)
export const myPlace = () => here.list.find(({ id }) => id === here.at) ?? null
/** What the server says about this device. Those it does not name any more are signed out, and everything of theirs stays here. */
export const setPlaces = (profiles: readonly Mine[]) =>
  change((list) => {
    const from = ({ id, username, isAlwaysAsked, face }: Mine): Place => ({ id, username, isAlwaysAsked, face, ...(list.find((each) => each.id === id)?.wasAsked && { wasAsked: true }) })
    const known = list.map((each): Place => {
      const mine = profiles.find(({ id }) => id === each.id)
      return mine ? from(mine) : { ...each, isOut: true }
    })
    return { list: [...known, ...profiles.filter(({ id }) => !list.some((each) => each.id === id)).map(from)] }
  })
/** One that has just come to this device, or is back. */
export const addPlace = ({ id, username, isAlwaysAsked, face }: Mine) =>
  change((list) => {
    const place: Place = { id, username, isAlwaysAsked, face }
    return { list: list.some((each) => each.id === id) ? list.map((each) => (each.id === id ? place : each)) : [...list, place] }
  })
export const changePlace = (id: string, how: Partial<Place>) => change((list) => ({ list: list.map((each) => (each.id === id ? { ...each, ...how } : each)) }))
/** One that is signed out makes room. What the server has of it stays there. */
export const forgetPlace = (id: string) => change((list) => ({ list: list.filter((each) => each.id !== id) }))
/** Nobody has ever used this number, and it cannot be used: another one takes its place, and everything else stays. */
export function renumber(): string {
  const id = anyId()
  change(() => ({ at: id, ...(here.home === here.at && { home: id }) }))
  return id
}
export const newNumber = anyId

/** What a profile brings along that has never been on this device. What is here already is never touched. */
export function furnish({ id, face, settings }: Mine) {
  const give = (key: string, value: unknown) => {
    const name = nameFor(id, key)
    if (value && readText('localStorage', name) === null) writeText('localStorage', name, JSON.stringify(value))
  }
  give('taroker.people', face && [face])
  give('taroker.settings', settings)
}

/** The next page that loads belongs to this one, and goes straight on. */
const CAME = 'taroker.came'
export function playAs(id: string, next = './#/') {
  change(() => ({ at: id }))
  writeText('sessionStorage', CAME, '1')
  const address = new URL(next, document.baseURI)
  const isSame = address.pathname === location.pathname && address.search === location.search
  history.replaceState(null, '', address)
  if (isSame) location.reload()
  else location.assign(address)
}
/** Whether somebody has just been chosen, and nobody has to ask again. Only true once. */
export function hasCome(): boolean {
  const has = readText('sessionStorage', CAME) !== null
  writeText('sessionStorage', CAME, null)
  return has
}

// ---------- Always Ask ----------

const PASS = 'taroker.pass'
const passes = () => (parsed(readText('sessionStorage', PASS)) ?? {}) as Record<string, string>
/** What the server gave for the right passcode. It is gone with this window, and worth nothing without the cookie. */
export const passOf = (id: string): string | undefined => passes()[id]
export function keepPass(id: string, pass: string | null) {
  const { [id]: _, ...others } = passes()
  writeText('sessionStorage', PASS, JSON.stringify(pass ? { ...others, [id]: pass } : others))
  here = { ...here, list: [...here.list] }
  tell()
}
/** Whether the passcode is needed before this one can be used. */
export const isShut = (place: Place | null) => place !== null && (place.isOut === true || (place.isAlwaysAsked && !passOf(place.id)))
