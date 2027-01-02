import { useSyncExternalStore } from 'react'
import { VERSION } from '../../data'
import { SHORTEST_REPORT, type Kind, type Report } from '../../online/reports'
import { sound } from '../feel/sound'
import { version } from '../online'
import { account, hasServer } from '../profile/store'
import { settings } from '../settings'
import { askForMoves, takeAlong, type ToldMove } from './atTable'
import { send } from './outbox'
import { develop, takeShot, type Shot } from './picture'

/*
 * The red flag: one window for the whole app. It opens with B or with the flag, over whatever is on the screen. What was typed
 * stays when it is closed by mistake.
 */

interface Draft {
  kind: Kind
  words: string
  hasPicture: boolean
}
interface Open extends Draft {
  isOpen: boolean
  /** The last moves of computer players, the newest first. Empty away from a table. */
  moves: ToldMove[]
  move: number | null
  /** What became of it. */
  sent: 'sending' | 'sent' | 'later' | null
}
let now: Open = { isOpen: false, kind: 'bug', words: '', hasPicture: true, moves: [], move: null, sent: null }
/** The screen as it was when the flag was raised. */
let shot: Shot | null = null

const listeners = new Set<() => void>()
function set(change: Partial<Open>) {
  now = { ...now, ...change }
  listeners.forEach((listener) => listener())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useReport = () => useSyncExternalStore(subscribe, () => now, () => now)
/** Whether the window is open. A game alone waits for that, like for any other window. */
export const useIsReporting = () => useSyncExternalStore(subscribe, () => now.isOpen, () => now.isOpen)

/** On the page at GitHub nobody would ever get it. */
export const canReport = hasServer || import.meta.env.DEV

export function openReport() {
  if (now.isOpen || !canReport) return
  shot = takeShot()
  sound.pick(3)
  set({ isOpen: true, sent: null, moves: [], move: null })
  askForMoves((moves) => now.isOpen && set({ moves, move: now.move ?? moves[0]?.id ?? null }))
}
export function closeReport() {
  if (!now.isOpen) return
  shot = null
  sound.drop()
  set({ isOpen: false, sent: null })
}
export const changeReport = (change: Partial<Draft & { move: number }>) => set(change)

/** So long "Sent" stays. */
const SENT = 900
/** A picture that takes longer than this is left out. */
const PATIENCE = 6000
/** False if there is nothing to send yet. */
export function sendReport(): boolean {
  const { words, moves, hasPicture } = now
  // "Bot Move" is only there at a table.
  const kind = now.kind === 'move' && moves.length === 0 ? 'bug' : now.kind
  if (now.sent || (kind !== 'move' && words.trim().length < SHORTEST_REPORT)) return false
  const about: Report['about'] = {
    // Which table it is says nothing, and would let others in.
    screen: location.pathname.includes('/t/') ? `room ${location.hash}` : location.hash,
    size: `${innerWidth}x${innerHeight}`,
    browser: navigator.userAgent,
    language: navigator.language,
    settings: settings(),
  }
  const report = { id: crypto.randomUUID(), kind, words, at: new Date().toISOString(), version: VERSION, build: version(), about, profile: account()?.profile ?? null, ...takeAlong(kind === 'move' ? now.move : null) }
  const taken = shot
  shot = null
  set({ sent: 'sending', words: '' })
  const late = new Promise<null>((done) => setTimeout(() => done(null), PATIENCE))
  void Promise.race([hasPicture && taken ? develop(taken).catch(() => null) : null, late])
    .then((picture) => send({ ...report, picture }))
    .catch(() => false)
    .then((isThere) => {
      // Closed in the meantime: it goes its way all the same.
      if (now.sent !== 'sending') return
      set({ sent: isThere ? 'sent' : 'later' })
      sound.ready(2)
      setTimeout(() => now.sent && now.sent !== 'sending' && closeReport(), isThere ? SENT : 2 * SENT)
    })
  return true
}
