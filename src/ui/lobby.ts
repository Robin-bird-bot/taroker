import { useEffect, useSyncExternalStore } from 'react'
import type { Game } from '../data'
import type { FromLobby, OpenTable, ToLobby } from '../online/messages'
import { lineTo } from './online'

/* The list of open tables, which changes by itself for as long as somebody looks at it. */

/** So long may the first answer take, and every later one. */
const SLOW = 8_000
const AGAIN_AFTER = 1_500
/** An open line can be dead without anybody noticing, so it is asked now and then. */
const ASK_EVERY = 20_000

type Answer = Extract<FromLobby, { type: 'enter' | 'closed' }>
interface Look {
  game: Game
  tables: OpenTable[] | null
  line: WebSocket
  timer?: ReturnType<typeof setTimeout>
  answered?: (answer: Answer | null) => void
}
let look: Look | null = null
let looking = 0
let leaving: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

function open(game: Game, tables: OpenTable[] | null) {
  const mine: Look = { game, tables, line: lineTo(`tables/${game}`) }
  look = mine
  const lose = () => {
    if (look !== mine) return
    clearTimeout(mine.timer)
    mine.answered?.(null)
    mine.line.onclose = mine.line.onmessage = null
    mine.line.close()
    // What was there last stays in sight until there is something newer.
    mine.timer = setTimeout(() => look === mine && open(game, mine.tables), AGAIN_AFTER)
  }
  const ask = () => {
    mine.line.send('ping')
    mine.timer = setTimeout(lose, SLOW)
  }
  mine.timer = setTimeout(lose, SLOW)
  mine.line.onclose = lose
  mine.line.onmessage = ({ data }) => {
    clearTimeout(mine.timer)
    mine.timer = setTimeout(ask, ASK_EVERY)
    if (data === 'pong') return
    const message = JSON.parse(data as string) as FromLobby
    if (message.type !== 'tables') return mine.answered?.(message)
    mine.tables = message.tables
    tell()
  }
}
function shut() {
  const last = look
  look = null
  if (!last) return
  clearTimeout(last.timer)
  last.answered?.(null)
  last.line.onclose = last.line.onmessage = null
  last.line.close()
  tell()
}
function lookFor(game: Game) {
  clearTimeout(leaving)
  if (look?.game === game) return
  shut()
  open(game, null)
}
/** From one screen to the next the line stays open. */
const stopLooking = () => {
  clearTimeout(leaving)
  leaving = setTimeout(() => looking === 0 && shut(), 1_000)
}

/** The list as it is now, for whoever has only asked for it. Null without a connection. */
export async function openTables(game: Game): Promise<OpenTable[] | null> {
  lookFor(game)
  if (!look!.tables) {
    await new Promise<void>((done) => {
      const finish = () => {
        clearTimeout(timer)
        listeners.delete(heard)
        done()
      }
      const heard = () => (look?.tables || look?.game !== game) && finish()
      const timer = setTimeout(finish, SLOW)
      listeners.add(heard)
    })
  }
  const tables = look?.game === game ? look.tables : null
  if (looking === 0) stopLooking()
  return tables
}

const known = () => look?.tables ?? null
/** The list for as long as this screen is open. Null until it is there. */
export function useTables(game: Game): OpenTable[] | null {
  useEffect(() => {
    looking++
    lookFor(game)
    return () => {
      looking--
      if (looking === 0) stopLooking()
    }
  }, [game])
  return useSyncExternalStore(subscribe, known, known)
}

/** Wants to come in. Answers with the address of the table, or with what is in the way. */
export function knock(door: string, password?: string): Promise<Answer | { type: 'closed'; why: 'line' }> {
  const at = look
  if (!at || at.line.readyState !== WebSocket.OPEN) return Promise.resolve({ type: 'closed', why: 'line' })
  at.answered?.(null)
  return new Promise((done) => {
    const answer = (what: Answer | null) => {
      clearTimeout(timer)
      if (at.answered === answer) at.answered = undefined
      done(what ?? { type: 'closed', why: 'line' })
    }
    const timer = setTimeout(() => answer(null), SLOW)
    at.answered = answer
    at.line.send(JSON.stringify({ type: 'knock', door, ...(password !== undefined && { password }) } satisfies ToLobby))
  })
}
