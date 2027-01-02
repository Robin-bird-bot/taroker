import { useSyncExternalStore } from 'react'
import type { KeptMove } from '../online/history'
import type { Game } from '../data'
import { Connection, type Line, type Sight, type Status } from '../online/connection'
import { isRoomId, RAISED_EVERY, type Refusal, type RoomNews, type ToRoom } from '../online/messages'
import { chosen } from './taroker/setup/chosen'
import { chosenBots, MOST_BOTS, wordsFor } from './table/bots'
import { chosen as chosenForWarot } from './warot/setup/chosen'
import { sound } from './feel/sound'
import { own } from './profile/here'
import { account, getNews } from './profile/store'
import type { Answer } from '../profile/profile'
import type { Mode } from './mode'
import { myPeople, sitDown } from './table/people'
import { hear } from './table/reacting'

/*
 * The room this device is in, if any: what it knows of it, and what of the game is on the table. The rules run on the
 * server. Whatever a table does goes there and comes back as something new to see.
 */

/** A game as it lies on the table here. That can be a little behind the room, while somebody still looks at a result. */
export interface OnTable {
  /** Another one: the table is set up anew, because it is another game or a gap that nobody has seen. */
  id: string
  /** It begins now, so its first round is still to be dealt. */
  isNew: boolean
  sight: Sight
  /** When it came, for the time that is left. */
  at: number
  news: RoomNews
}
export interface Online {
  id: string
  status: Status
  why: Refusal | null
  news: RoomNews | null
  /** What is played there, as soon as that is known. */
  game: Game | null
  /** For whoever comes by the list of open tables. Only the host knows it. */
  password: string
  you: number
  table: OnTable | null
  /** What you have earned with the game on the table, as soon as it is over and your profile knows. */
  earned: Answer | null
}

let connection: Connection | null = null
let table: OnTable | null = null
let earned: { game: number; answer: Answer } | null = null
/** The room has gone on while this device still shows how a round or a game ended. */
let held: OnTable | null = null
let heldFor: ReturnType<typeof setTimeout> | undefined
/** So long can anybody go on looking at a result after somebody else has pressed on. For whoever only watches it goes on by itself then. */
const LONGEST_LOOK = 8_000
const WATCHED_LOOK = 4_200
/** Next was pressed here, so nothing is held back until it has happened. */
let goesOn = false
/** A move is on its way. One at a time. */
let isWaiting = false
/** The connection went while a move was on its way, so nobody here knows what became of it. */
let isUnsure = false
let gaps = 0

let current: Online | null = null
const listeners = new Set<() => void>()
function tell() {
  if (!connection) current = null
  else {
    const { id, status, why, news, game, password, you } = connection
    current = { id, status, why, news, game, password, you, table, earned: table && earned?.game === table.sight.game ? earned.answer : null }
  }
  // Everyone at the table, as they were in this game.
  const { you = 0, seats = null } = (table?.sight.view ?? {}) as unknown as { you?: number; seats?: [number, number] | null }
  sitDown(table && table.news.seats.map(({ person, away, kind, brain, worn }) => ({ ...person, away, ...(worn && { worn }), isComputer: kind === 'computer', ...(brain && { brain: wordsFor(table!.news.game, brain) }) })), you, seats)
  listeners.forEach((listener) => listener())
}

const phaseOf = ({ view }: Sight) => (view as unknown as { phase: string }).phase
const isResult = (sight: Sight) => phaseOf(sight) === 'roundEnd' || phaseOf(sight) === 'gameOver'
const sameView = (one: Sight, two: Sight) => one.game === two.game && JSON.stringify(one.view) === JSON.stringify(two.view)

function lay(next: OnTable | null) {
  clearTimeout(heldFor)
  heldFor = undefined
  held = null
  goesOn = false
  table = next
}
function onSight(sight: Sight) {
  isWaiting = false
  const wasUnsure = isUnsure
  isUnsure = false
  const news = connection!.news!
  const isSameGame = table?.sight.game === sight.game
  // What came while there was no connection has not been seen. Then it is shown as it is now.
  const isGap = !table || (sight.isFresh && (wasUnsure || !sameView(table.sight, sight)))
  const next: OnTable = {
    id: isGap || !isSameGame ? `${sight.game} ${++gaps}` : table!.id,
    isNew: !sight.isFresh && !isSameGame,
    sight, news, at: performance.now(),
  }
  // Warot waits until everyone is ready, so there is nothing to hold back between its rounds.
  const hasWaited = connection!.game === 'warot' && table !== null && phaseOf(table.sight) === 'roundEnd'
  const isLooking = table !== null && isResult(table.sight) && !goesOn && !hasWaited && (!isSameGame || phaseOf(sight) !== phaseOf(table.sight))
  if (isLooking && !isGap) {
    if (!held) {
      clearTimeout(heldFor)
      heldFor = setTimeout(() => (lay(held), tell()), connection!.isWatching ? WATCHED_LOOK : LONGEST_LOOK)
    }
    // A new game that has gone on a little in the meantime still has to be dealt.
    held = held?.sight.game === sight.game ? { ...next, id: held.id, isNew: held.isNew } : next
  } else lay(next)
  tell()
}

/** The version of the app: the name of its main file, which is another one each time. While it is being built there is none. */
export const version = () => document.querySelector<HTMLScriptElement>('script[src*="/index-"]')?.src.match(/(index-[\w-]+)\.js/)?.[1] ?? ''

function kept(storage: 'localStorage' | 'sessionStorage', key: string, value?: string): string | null {
  try {
    if (value !== undefined) window[storage].setItem(key, value)
    return window[storage].getItem(key)
  } catch {
    // Without storage a room is left when the page is closed.
    return null
  }
}
const TAB = 'taroker.tab'
const KEYS = own('taroker.rooms')
/** How many rooms a device can come back to. */
const MANY = 8
const anyText = () => [...crypto.getRandomValues(new Uint8Array(12))].map((byte) => byte.toString(16).padStart(2, '0')).join('')
let tab: string | null = null
const thisTab = () => (tab ??= kept('sessionStorage', TAB) ?? kept('sessionStorage', TAB, anyText()) ?? anyText())
const keysOf = (storage: 'localStorage' | 'sessionStorage'): [id: string, key: string][] => {
  try {
    const saved: unknown = JSON.parse(kept(storage, KEYS) ?? '[]')
    return Array.isArray(saved) ? saved.filter((each) => Array.isArray(each) && each.length === 2) : []
  } catch {
    return []
  }
}

const server = (path: string) => new URL(`./api/${path}`, document.baseURI)
/** A line to the server that stays open. */
export function lineTo(path: string): WebSocket {
  const address = server(path)
  address.protocol = address.protocol.replace('http', 'ws')
  return new WebSocket(address)
}
const dial = (id: string) => lineTo(`rooms/${id}`) as unknown as Line

/** Goes into a room, or stays in it. */
export function enter(id: string) {
  if (connection?.id === id && connection.status !== 'left') return
  leaveRoom()
  connection = new Connection(
    id,
    {
      dial,
      person: () => myPeople()[0],
      tab: thisTab(),
      version: version(),
      account,
      // The window's own seat first. A new window has none, and tries the last one of this device.
      keyFor: (of) => (['sessionStorage', 'localStorage'] as const).flatMap(keysOf).find(([each]) => each === of)?.[1] ?? null,
      keepKey: (of, key) => {
        for (const storage of ['sessionStorage', 'localStorage'] as const) kept(storage, KEYS, JSON.stringify([[of, key], ...keysOf(storage).filter(([each]) => each !== of)].slice(0, MANY)))
      },
    },
    {
      onChange: () => {
        if (!connection) return
        const { status, news } = connection
        if (status !== 'here') {
          isUnsure ||= isWaiting
          isWaiting = false
        }
        if (status === 'refused' && connection.why === 'version' && renew()) return
        // Everyone is back in the room. Only whoever is still looking at how the game ended stays a little longer.
        if (news && news.table === null && table) {
          if (!isResult(table.sight)) lay(null)
          else if (connection.isWatching) heldFor ??= setTimeout(() => (lay(null), tell()), WATCHED_LOOK)
        }
        if (news && news.table === table?.sight.game && table && table.news !== news) table = { ...table, news }
        if (news && held && news.table === held.sight.game) held = { ...held, news }
        tell()
      },
      onSight,
      onMoves: (moves) => whenMoves?.(moves),
      onReaction: hear,
      onEarned: (game, answer) => {
        // The balance comes first, so that there is something for the tickets to fly into.
        void getNews().then(() => {
          earned = { game, answer }
          tell()
        })
      },
      onRaised: (seat, places) => raising.forEach((tellOf) => tellOf(seat, places)),
      onRefused: () => {
        isWaiting = false
        sound.drop()
      },
    },
  )
  tell()
}
/** Left on purpose, so there is nothing to come back to. */
function forget(id: string) {
  for (const storage of ['sessionStorage', 'localStorage'] as const) kept(storage, KEYS, JSON.stringify(keysOf(storage).filter(([each]) => each !== id)))
}
/** Loads the page once more, for the version that is online now. Only once for each, or it might go on for ever. */
function renew(): boolean {
  const last = 'taroker.renewed'
  if (kept('sessionStorage', last) === version()) return false
  kept('sessionStorage', last, version())
  location.reload()
  return true
}
export function leaveRoom() {
  if (!connection) return
  const old = connection
  forget(old.id)
  connection = null
  earned = null
  lay(null)
  isWaiting = isUnsure = false
  old.leave()
  tell()
}
/** Tries again after another window had taken over. */
export function takeOver() {
  const id = connection?.id
  connection = null
  lay(null)
  if (id) enter(id)
}

export const say = (message: ToRoom) => connection?.say(message) ?? false

// ---------- The game ----------

/** Sends a move. Whether it is allowed is known a moment later, but a second one before that does not count. */
export function sendMove<Action extends { type: string }>(action: Action, { isQuiet = false, isOut = false } = {}): boolean {
  if (!table || held || (isWaiting && !isQuiet)) return false
  if (!say({ type: 'action', number: table.sight.number, action, ...(isOut && { out: true as const }) })) {
    isUnsure = true
    return false
  }
  if (!isQuiet) isWaiting = true
  return true
}
// ---------- The raised places of a hand ----------

type TellRaised = (seat: number, places: number[]) => void
const raising = new Set<TellRaised>()
/** Tells a table each time somebody else raises other places of their hand than before. */
export function onRaised(tellOf: TellRaised): () => void {
  raising.add(tellOf)
  return () => void raising.delete(tellOf)
}
let waitingPlaces: { number: number; places: number[] } | null = null
let toldAt = -Infinity
/** Tells the others which places of your hand are raised, a few times a second at most. Never which cards those are. */
export function sayRaised(places: number[]) {
  if (!table) return
  const isDue = waitingPlaces === null
  waitingPlaces = { number: table.sight.number, places }
  if (!isDue) return
  const tellThem = () => {
    if (waitingPlaces) say({ type: 'raised', ...waitingPlaces })
    waitingPlaces = null
    toldAt = performance.now()
  }
  const wait = toldAt + RAISED_EVERY - performance.now()
  if (wait > 0) setTimeout(tellThem, wait)
  else tellThem()
}

/** On from the end of a round or of a game. Everyone does this for themselves, and the first one who plays moves the room on. */
export function goOnFromResult() {
  if (!table) return
  if (held) {
    lay(held)
    return tell()
  }
  if (connection?.isWatching) return
  if (phaseOf(table.sight) !== 'gameOver') {
    goesOn = sendMove({ type: 'nextRound' })
    return
  }
  say({ type: 'again' })
  lay(null)
  tell()
}
/** Ready for what comes next. The room goes on once everybody is. */
/** For a report: what the computer players at this table did last. False when there is no table. */
export function askMoves(then: (moves: KeptMove[]) => void): boolean {
  if (!table) return false
  whenMoves = then
  say({ type: 'moves' })
  return true
}
let whenMoves: ((moves: KeptMove[]) => void) | null = null
/** For a report: which seat this device has at a table where a game is going on. */
export function seatHere(): { room: string; key: string } | null {
  const key = table && connection && (['sessionStorage', 'localStorage'] as const).flatMap(keysOf).find(([id]) => id === connection!.id)?.[1]
  return key ? { room: connection!.id, key } : null
}

export const sayReady = () => table !== null && say({ type: 'ready', number: table.sight.number })
/** The table has shown everything up to here. */
export const hasShown = (number: number) => say({ type: 'shown', number })

// ---------- Ways into a room ----------

export const NO_SERVER = 'No connection. Try again in a moment'
export const REFUSALS: Record<Exclude<Refusal, 'move'>, string> = {
  'no-room': 'That table is gone',
  full: 'That table is full',
  version: 'There is a newer version. Load this page again',
  elsewhere: 'You are playing in another window',
}

/** Makes a table. Null if that did not work. */
export async function makeRoom(game: Game, mode: Mode): Promise<string | null> {
  try {
    const answer = await fetch(server('rooms'), { method: 'POST', body: JSON.stringify({ game, settings: game === 'taroker' ? chosen().settings : chosenForWarot(), bots: chosenBots(game, MOST_BOTS), mode }), signal: AbortSignal.timeout(10_000) })
    const { id } = (await answer.json()) as { id: string }
    if (answer.ok && isRoomId(id)) return id
  } catch {
    // No network, or a place without a server.
  }
  return null
}

/** The table where this device is in the middle of a game, if there is one. Whoever only opens the address goes back there. */
export async function gameToReturnTo(): Promise<string | null> {
  const [last] = keysOf('localStorage')
  if (!last || !isRoomId(last[0])) return null
  try {
    const answer = await fetch(server(`rooms/${last[0]}`), { method: 'POST', body: last[1], signal: AbortSignal.timeout(6_000) })
    const { isYours } = (await answer.json()) as { isYours: unknown }
    return isYours === true ? last[0] : null
  } catch {
    return null
  }
}

export const onlineNow = () => current
export const onOnline = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useOnline = () => useSyncExternalStore(onOnline, () => current, () => current)

/** Phones cut the line when the screen goes dark. Once it is lit again there is no time to lose. */
export function listenForReturn() {
  const wake = () => document.visibilityState === 'visible' && connection?.wake()
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('online', wake)
  window.addEventListener('pagehide', () => connection?.rest())
  window.addEventListener('pageshow', wake)
}
