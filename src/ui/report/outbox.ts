import { readReport, type Report } from '../../online/reports'
import { hasServer } from '../profile/store'

/*
 * Reports on their way to the server. Each is kept on this device until the server has it, so nothing is lost without a
 * connection. They are too large for where the games are saved, so they have a place of their own.
 */

const SHELF = 'reports'
const SLOW = 20_000
/** So many wait here at most. The oldest go first. */
const MOST = 20

/** Only for now, where a browser does not let anything be kept. */
const memory = new Map<string, Report>()
function open(): Promise<IDBDatabase | null> {
  return new Promise((done) => {
    try {
      const asked = indexedDB.open('taroker', 1)
      asked.onupgradeneeded = () => asked.result.createObjectStore(SHELF, { keyPath: 'id' })
      asked.onsuccess = () => done(asked.result)
      asked.onerror = asked.onblocked = () => done(null)
    } catch {
      done(null)
    }
  })
}
async function shelf<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const base = await open()
  if (!base) return null
  try {
    return await new Promise<T | null>((done) => {
      const asked = work(base.transaction(SHELF, mode).objectStore(SHELF))
      asked.onsuccess = () => done(asked.result)
      asked.onerror = () => done(null)
    })
  } catch {
    return null
  } finally {
    base.close()
  }
}
async function waiting(): Promise<Report[]> {
  const kept = (await shelf<Report[]>('readonly', (store) => store.getAll())) ?? []
  return [...kept, ...[...memory.values()].filter(({ id }) => !kept.some((one) => one.id === id))].sort((a, b) => a.at.localeCompare(b.at))
}
async function forget(id: string) {
  memory.delete(id)
  await shelf('readwrite', (store) => store.delete(id))
}

/** Sends one. True if the server has it now. False: it waits here and is tried again later. */
export async function send(report: Report): Promise<boolean> {
  if ((await shelf('readwrite', (store) => store.put(report))) === null) memory.set(report.id, report)
  const all = await waiting()
  for (const { id } of all.slice(0, Math.max(0, all.length - MOST))) await forget(id)
  await sendWaiting()
  return !(await waiting()).some(({ id }) => id === report.id)
}

let sending: Promise<void> | null = null
/** One after the other, the oldest first. What the server does not take today stays for tomorrow. */
export function sendWaiting(): Promise<void> {
  const before = sending ?? Promise.resolve()
  const mine = before.then(async () => {
    if (!hasServer) return
    for (const report of await waiting()) {
      const answer = await fetch(new URL('./api/reports', document.baseURI), { method: 'POST', body: JSON.stringify(report), signal: AbortSignal.timeout(SLOW) }).catch(() => null)
      // One that the server does not understand would only stand in the way of the others.
      if (!answer?.ok && answer?.status !== 400) return
      await forget(report.id)
    }
  })
  sending = mine.finally(() => void (sending === mine && (sending = null)))
  return mine
}

/** What somebody pointed out before A 1.0, if it never got to the server, goes along as well. */
async function takeOld() {
  const OLD = 'taroker.badMoves'
  try {
    const list: unknown = JSON.parse(localStorage.getItem(OLD) ?? '[]')
    localStorage.removeItem(OLD)
    localStorage.removeItem('taroker.testing')
    if (!Array.isArray(list)) return
    for (const { game, version, at, words, seat, action, best, memory: remembered, state } of list) {
      const report = readReport({
        id: crypto.randomUUID(), kind: 'move', words, at, version: 'A 0', build: version, about: {}, profile: null, picture: null, table: null,
        moment: { game, seat: -1, watches: null, start: state, moves: [], state, bot: { seat, action, best, memory: remembered, state } },
      })
      if (report) await send(report)
    }
  } catch {
    // Nothing that can be read.
  }
}
/** Once, when the app begins: what waits is sent, and again whenever the connection is back. */
export function beginOutbox() {
  if (!hasServer) return
  void takeOld().then(sendWaiting)
  window.addEventListener('online', () => void sendWaiting())
}
