import { useSyncExternalStore } from 'react'
import type { Reply } from '../../profile/account'
import type { Game } from '../../data'
import type { Brain } from '../../engine/brains'
import { botDeck } from '../../profile/botDecks'
import { readyDeck, type Cards } from '../../profile/brings'
import { startDeck } from '../../profile/decks'
import type { Worth } from '../../profile/move'
import type { Played } from '../../profile/played'
import { asked, completed, newProfile, type Answer, type Ask, type Profile } from '../../profile/profile'
import { alone, arrived, failed, newKept, packed, shown, wished, type Kept, type Wish } from '../../profile/sync'
import { today } from './day'

/*
 * The profile of whoever uses this device: tickets, cards, decks, looks and stats. It lives on the server, and here is a copy
 * with everything that has not got there yet. Who it belongs to is a long random number with a secret, both made up here.
 */

const KEY = 'taroker.profile'
/** How long an answer may take. */
const SLOW = 12_000
/** How often it tries again, as long as something waits. */
const RETRY = 45_000
/** The page on GitHub has no server, and neither has the app while it is being built. There the device answers by itself. */
export const hasServer = typeof location !== 'undefined' && !import.meta.env.DEV && !location.hostname.endsWith('.github.io')

const anyText = (length: number) => [...crypto.getRandomValues(new Uint8Array(length))].map((byte) => 'abcdefghijklmnopqrstuvwxyz012345'[byte % 32]).join('')
const fresh = () => newKept(anyText(32), anyText(32), anyText(8), Date.now(), today())

function isKept(value: unknown): value is Kept {
  const { id, secret, device, n, copy, sent, queue } = (value ?? {}) as Partial<Kept>
  return typeof id === 'string' && typeof secret === 'string' && typeof device === 'string' && Number.isInteger(n) && typeof copy === 'object' && Array.isArray(sent) && Array.isArray(queue)
}
/** Whoever it belongs to is never lost, even if nothing else can be read. The server has the rest. */
function copyOf(copy: Profile): Profile {
  try {
    return completed(copy)
  } catch {
    return newProfile(Date.now(), today())
  }
}
function load(): Kept | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    // What was stored by an older version may not have everything yet.
    return isKept(saved) ? { ...saved, copy: copyOf(saved.copy) } : null
  } catch {
    return null
  }
}
function save(now: Kept) {
  try {
    localStorage.setItem(KEY, JSON.stringify(now))
  } catch {
    // Not saved. It still counts until the page is closed, and what has reached the server is safe there.
  }
}

let kept: Kept = load() ?? fresh()
let view: Profile | null = null
let viewedOn = 0
const listeners = new Set<() => void>()
/** Another window may have changed it since. Whatever is stored counts. */
function change(how: (now: Kept) => Kept) {
  const next = how(load() ?? kept)
  if (next !== kept) save((kept = next))
  tell()
}
function tell() {
  view = null
  listeners.forEach((listener) => listener())
}
/** Rounds of games alone that go on right now. They count already, but are only reported at the end. */
let going: Played[] = []
export function setGoing(rounds: Played[]) {
  going = rounds
  tell()
}

/** The profile as it is now, with everything that is still on its way. */
export function profile(): Profile {
  const day = today()
  if (view && viewedOn === day) return view
  viewedOn = day
  const now = Date.now()
  return (view = going.reduce((so, played) => asked(so, { do: 'played', played }, { now, chance: () => 0, from: 'device' })[0], shown(kept, now, day)))
}
export const onProfile = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useProfile = () => useSyncExternalStore(onProfile, profile, profile)
/** Whether the deck they have chosen can be played with. */
export const hasReadyDeck = (game: Game) => readyDeck(profile(), game) !== null
/** What everyone brings to a game on this device: you first, and then each computer player a deck that fits the way it plays. */
export const decksAlone = (game: Game, brains: readonly Brain[]): Cards[] => [readyDeck(profile(), game) ?? startDeck(game).cards, ...brains.map((brain) => botDeck(game, brain))]
/** Where a table sends what is earned there. */
export const account = () => (hasServer ? { profile: kept.id, zone: new Date().getTimezoneOffset() } : null)
/** A pack that was bought just as the connection broke. It can still be opened. */
export const missedPack = () => kept.missed ?? null
export const forgetMissed = () => change(({ missed: _, ...now }) => now)

// ---------- Asking the server ----------

const awaited = new Map<string, { done: (answer: Answer) => void; lost: () => void }>()
const answerAll = (answers: { key: string; answer: Answer }[]) => {
  for (const { key, answer } of answers) {
    awaited.get(key)?.done(answer)
    awaited.delete(key)
  }
}
/** The server cannot make anything of it, and never will. */
class Nonsense extends Error {}
async function post(path: string, body: unknown): Promise<unknown> {
  const response = await fetch(new URL(`./api/profile${path}`, document.baseURI), { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(SLOW) })
  if (response.status === 400) throw new Nonsense()
  if (!response.ok) throw new Error(`The server said ${response.status}.`)
  return response.json()
}

let sending: Promise<void> | null = null
let isNewsWanted = false
let retry: ReturnType<typeof setTimeout> | undefined
/** Only one window at a time, so that no number is given twice. */
const inTurn = <T,>(work: () => Promise<T>): Promise<T> => (typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request(KEY, work) : work())
/** Sends everything that waits. What does not arrive is tried again later. */
function send(): Promise<void> {
  return (sending ??= sendAll().finally(() => {
    sending = null
    // Something may have come just as the last one was done.
    if (!retry && kept.queue.length > 0) void send()
  }))
}
async function sendAll() {
  clearTimeout(retry)
  retry = undefined
  try {
    await inTurn(async () => {
      for (;;) {
        change((now) => packed(now)[0])
        const [, letter] = packed(kept)
        if (letter.asks.length === 0 && !isNewsWanted) return
        isNewsWanted = false
        if (!hasServer) {
          const [next, answers] = alone(kept, Date.now(), () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32)
          change(() => next)
          answerAll(answers)
          continue
        }
        const reply = (await post('', letter)) as Reply
        let answers: { key: string; answer: Answer }[] = []
        change((now) => {
          const [next, done] = arrived(now, reply, (key) => awaited.has(key))
          answers = done
          return next
        })
        answerAll(answers)
      }
    })
  } catch (error) {
    giveUp()
    if (error instanceof Nonsense) change((now) => ({ ...now, sent: [] }))
    retry = setTimeout(() => void send(), RETRY)
  }
}
/** Nobody waits any longer for what has to be decided by the server. */
function giveUp() {
  let given: string[] = []
  change((now) => {
    const [next, names] = failed(now)
    given = names
    return next
  })
  for (const key of given) {
    awaited.get(key)?.lost()
    awaited.delete(key)
  }
}

function put(ask: Ask): [Wish, Answer] {
  const wish = { key: anyText(10), ask }
  let answer: Answer = {}
  change((now) => {
    const [next, what] = wished(now, wish, Date.now(), today())
    answer = what
    return next
  })
  return [wish, answer]
}
/** Something the device can work out by itself. It counts at once, and the server hears of it when it can. */
export function tellServer(ask: Ask): Answer {
  const [, answer] = put(ask)
  void send()
  return answer
}
let soon: ReturnType<typeof setTimeout> | undefined
/** The same for what changes many times in a row, such as a deck: it is kept at once, and sent when it has been quiet for a while. */
export function tellSoon(ask: Ask): Answer {
  const [, answer] = put(ask)
  clearTimeout(soon)
  soon = setTimeout(sendNow, 2500)
  return answer
}
/** Sends what would have waited a little. Done once the server has it, or could not be reached. */
export function sendNow(): Promise<void> {
  clearTimeout(soon)
  soon = undefined
  return kept.queue.length + kept.sent.length > 0 ? send() : Promise.resolve()
}
/** Something only the server can decide. Null: there is no connection, and it will not happen later either. */
export function askServer(ask: Ask): Promise<Answer | null> {
  const [{ key }] = put(ask)
  const answer = new Promise<Answer | null>((resolve) => awaited.set(key, { done: resolve, lost: () => resolve(null) }))
  void send()
  return answer
}
/** A game at a table with others has changed something. */
export function getNews(): Promise<void> {
  isNewsWanted = true
  return send()
}

/** From now on: a visit at the beginning, one on every new day, and whatever had to wait for a connection. */
export function beginProfile() {
  const visit = () => void tellServer({ do: 'hello', day: today() })
  visit()
  window.addEventListener('online', () => void send())
  window.addEventListener('storage', ({ key }) => {
    if (key !== KEY) return
    kept = load() ?? kept
    tell()
  })
  let day = today()
  const look = () => {
    if (document.visibilityState !== 'visible' || today() === day) return
    day = today()
    visit()
  }
  document.addEventListener('visibilitychange', look)
  setInterval(look, 30_000)
}

// ---------- Another device ----------

/** A code for another device, and how long it is good. Null without a connection. */
export async function makeCode(person: unknown): Promise<{ code: string; until: number } | null> {
  if (!hasServer) return null
  await send()
  try {
    return (await post('/code', { id: kept.id, secret: kept.secret, person })) as { code: string; until: number }
  } catch {
    return null
  }
}
export type Look = { yours: Worth; theirs: Worth } | { no: 'wrong' | 'same' | 'offline' } | { no: 'pause'; until: number }
/** What a code would bring, and what this device would lose. */
export async function lookAt(code: string): Promise<Look> {
  if (!hasServer) return { no: 'offline' }
  await send()
  try {
    return (await post('/join', { id: kept.id, secret: kept.secret, code })) as Look
  } catch {
    return { no: 'offline' }
  }
}
/** Joins the profile behind a code. Gives back who they are on the other device, or null if it did not work. */
export async function moveTo(code: string): Promise<{ person: unknown } | null> {
  try {
    const found = (await post('/join', { id: kept.id, secret: kept.secret, code, take: true })) as { id?: string; secret?: string; person?: unknown }
    if (!found.id || !found.secret) return null
    const { id, secret } = found
    change(() => ({ ...fresh(), id, secret }))
    isNewsWanted = true
    await send()
    return { person: found.person }
  } catch {
    return null
  }
}
