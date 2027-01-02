import { useSyncExternalStore } from 'react'
import type { Reply } from '../../profile/account'
import type { Mine } from '../../profile/signing'
import type { Game } from '../../data'
import type { Brain } from '../../engine/brains'
import { botDeck } from '../../profile/botDecks'
import { readyDeck, type Cards } from '../../profile/brings'
import { startDeck } from '../../profile/decks'
import { hasOwn, worthOf } from '../../profile/worth'
import type { Played } from '../../profile/played'
import { asked, completed, newProfile, type Answer, type Ask, type Profile } from '../../profile/profile'
import { alone, arrived, failed, newKept, packed, shown, wished, type Kept, type Wish } from '../../profile/sync'
import { today } from './day'
import { furnish, isShut, me, myPlace, own, passOf, places, playAs, renumber, setPlaces } from './here'
import { hasServer, Nonsense, NotYours, post } from './server'

/*
 * The profile of whoever plays in this window: tickets, cards, decks, looks and stats. It lives on the server, and here is a
 * copy with everything that has not got there yet. Who may open it is settled by a cookie, see `here.ts`.
 */

const KEY = own('taroker.profile')
/** How often it tries again, as long as something waits. */
const RETRY = 45_000
export { hasServer }

const anyText = (length: number) => [...crypto.getRandomValues(new Uint8Array(length))].map((byte) => 'abcdefghijklmnopqrstuvwxyz012345'[byte % 32]).join('')
const fresh = () => newKept(me(), anyText(8), Date.now(), today())

function isKept(value: unknown): value is Kept {
  const { id, device, n, copy, sent, queue } = (value ?? {}) as Partial<Kept>
  return typeof id === 'string' && typeof device === 'string' && Number.isInteger(n) && typeof copy === 'object' && Array.isArray(sent) && Array.isArray(queue)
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
// ---------- Who this device is ----------

interface AtDesk {
  profiles: Mine[]
  isKnown: boolean
}
const askDesk = (bring: { id: string; secret?: string }[]) => post<AtDesk>('/here', { bring })
/** Whether nothing would be missed if this profile were not there. */
export const isUntouched = () => !hasOwn(worthOf(profile()))
/** Whether the server has said who this device is. `offline`: it could not be asked, and is tried again. */
export type Arrival = 'asking' | 'here' | 'offline'
let arrival: Arrival = hasServer ? 'asking' : 'here'
const setArrival = (next: Arrival) => {
  arrival = next
  tell()
}
export const arrivalNow = () => arrival
export const useArrival = () => useSyncExternalStore(onProfile, () => arrival, () => arrival)
let isStranger = false
/** Somebody is signed in here, but this window does not know yet who plays: everything else in the browser was gone. */
export const isNobodyYet = () => isStranger
let arriving: Promise<void> | null = null
/**
 * The first thing at every visit: the server says which profiles this device has, and its cookie is good for another year. A
 * profile from before there were cookies shows its secret once more. The secret is thrown away only when the cookie has come back.
 */
export function arrive(): Promise<void> {
  return (arriving ??= arriveNow()
    .catch((error: unknown) => {
      setArrival('offline')
      throw error
    })
    .finally(() => void (arriving = null)))
}
async function arriveNow() {
  kept = load() ?? kept
  const { secret } = kept
  const isHere = ({ profiles }: AtDesk) => profiles.some(({ id }) => id === kept.id)
  let desk = await askDesk(secret ? [{ id: kept.id, secret }] : [])
  if (secret && isHere(desk) && !desk.isKnown) desk = await askDesk([])
  if (secret && isHere(desk) && desk.isKnown) change(({ secret: _, ...now }) => now)
  if (!secret && !isHere(desk)) {
    isStranger = desk.profiles.length > 0 && isUntouched()
    if (!isStranger && (!kept.isKnown || isUntouched())) {
      desk = await askDesk([{ id: kept.id }])
      if (!isHere(desk)) {
        // The server knows the number, and its answer got lost the last time. Nothing is in it yet.
        const id = renumber()
        change((now) => ({ ...now, id }))
        desk = await askDesk([{ id }])
      }
    }
  }
  if (isHere(desk) && !kept.isKnown) change((now) => ({ ...now, isKnown: true }))
  setPlaces(desk.profiles)
  desk.profiles.forEach(furnish)
  setArrival('here')
  // A link leads straight on, with whoever played here last. The first screen asks.
  if (isStranger && !isAsking()) playAs(places()[0].id, location.href)
}
/** Whether the screen that is there now asks who is playing. */
let isAsking = () => false
export const asksWho = (how: () => boolean) => void (isAsking = how)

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
        if (arrival !== 'here') {
          await arrive()
          continue
        }
        if (isStranger || isShut(myPlace())) return giveUp()
        const reply = await post<Reply>('', { ...letter, pass: passOf(kept.id) })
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
    // It has to find out again who this device is.
    if (error instanceof NotYours) setArrival('asking')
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
/** The passcode was right, or somebody is signed in again: what has waited goes on its way. */
export function goOnSending() {
  isNewsWanted = true
  void send()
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
