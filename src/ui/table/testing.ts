import { useSyncExternalStore } from 'react'
import type { Game } from '../../data'
import { badMove, keep, type BadMove, type Kept, type KeptMove } from '../../online/badMoves'
import { ONLINE } from '../../online/games'

/*
 * Looking for bad moves of computer players. Only on devices that were switched to it: open the address once with `?test`,
 * and `?test=off` ends it. Everybody else never sees any of this.
 */

const SWITCH = 'taroker.testing'
const WAITING = 'taroker.badMoves'
/** So many wait here at most while there is no connection. */
const MOST_WAITING = 12

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Without storage it is only for now.
  }
}

/** What the address says about it, if anything. */
export function switchFrom(search: string): boolean | null {
  const said = new URLSearchParams(search).get('test')
  return said === null ? null : !['off', 'no', '0', 'false'].includes(said)
}
let isOn = read(SWITCH) === 'on'
/** Takes it from the address, once, and sends what is still waiting. */
export function readTesting(search = location.search) {
  const wanted = switchFrom(search)
  if (wanted !== null) {
    isOn = wanted
    write(SWITCH, wanted ? 'on' : null)
    if (!wanted) write(WAITING, null)
  }
  if (isOn) void sendWaiting()
}
export const isTesting = () => isOn

// ---------- The last moves ----------

let kept: Kept[] = []
let keptIn: unknown = null
/** On this device: remembers a move of a computer player. `game` is what belongs together: another one begins anew. */
export function keepMove(game: unknown, one: Omit<Kept, 'id'>) {
  if (!isOn) return
  kept = keep(keptIn === game ? kept : [], one)
  keptIn = game
}
/** The newest first. */
export const lastMoves = (): KeptMove[] => kept.map(({ id, seat, from, to }) => ({ id, seat, from, to })).reverse()

/** The version of the app: the name of its main file. While it is being built there is none. */
const version = () => document.querySelector<HTMLScriptElement>('script[src*="/index-"]')?.src.match(/(index-[\w-]+)\.js/)?.[1] ?? ''

/** Sends one in, or keeps it here until there is a connection. */
export function report(game: Game, id: number, words: string) {
  const one = kept.find((each) => each.id === id)
  if (!one) return
  const best = ONLINE[game].best(one.state, one.seat, one.memory)
  write(WAITING, JSON.stringify([...waiting(), badMove(game, one, best, words, version(), new Date().toISOString())].slice(-MOST_WAITING)))
  void sendWaiting()
}
function waiting(): BadMove[] {
  try {
    const list: unknown = JSON.parse(read(WAITING) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}
let isSending = false
async function sendWaiting() {
  if (isSending) return
  isSending = true
  try {
    for (let [one] = waiting(); one; [one] = waiting()) {
      const answer = await fetch(new URL('./api/badmoves', document.baseURI), { method: 'POST', body: JSON.stringify(one), signal: AbortSignal.timeout(20_000) })
      // One that the server does not understand would only stand in the way of the others.
      if (!answer.ok && answer.status !== 400) break
      write(WAITING, JSON.stringify(waiting().slice(1)))
    }
  } catch {
    // No connection. It is tried again with the next one, and when the app is opened again.
  }
  isSending = false
}

// ---------- At a table with others ----------

let asked: KeptMove[] | null = null
const listeners = new Set<() => void>()
/** What the room has answered, or null while it has not. */
export function hearMoves(moves: KeptMove[] | null) {
  asked = moves
  listeners.forEach((listener) => listener())
}
const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener))
export const useAskedMoves = () => useSyncExternalStore(subscribe, () => asked, () => asked)
