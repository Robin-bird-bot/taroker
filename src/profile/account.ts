import { asked, newProfile, PROFILE_VERSION, readAsk, type Answer, type Around, type Ask, type Profile } from './profile'
import type { Chance } from './packs'
import { newStats } from './stats'

/*
 * A profile together with what the server has to remember to keep it safe: who may use it, and what was answered last. Every
 * device numbers its requests. The same number again gets the same answer and does nothing, so that a request can be sent as
 * often as it takes. The Cloudflare part only stores this, all in one piece.
 */

export interface Account {
  profile: Profile
  /** Not the secret itself. */
  lock: string
  devices: Record<string, Device>
  /** The last reports that came from rooms, so that none counts twice. */
  rooms: string[]
  /** Codes that were typed wrong, see move.ts. */
  tries: Tries
}
interface Device {
  /** The last request that was done. */
  n: number
  /** The answers to those that came together with it. */
  answers: [n: number, answer: Answer][]
  seenAt: number
}
export interface Tries {
  wrong: number
  until: number
}

/** What a device sends. */
export interface Letter {
  id: string
  secret: string
  device: string
  asks: [n: number, ask: Ask][]
}
/** What it gets back: an answer to each, and how everything is now. */
export interface Reply {
  answers: [n: number, answer: Answer][]
  profile: Profile
}

const KEY = /^[a-z0-9]{32}$/
export const isKey = (value: unknown): value is string => typeof value === 'string' && KEY.test(value)
/** Requests in one letter, and letters that are longer than any device would write. */
export const MOST_ASKS = 25
export const LONGEST_LETTER = 600_000
const MOST_DEVICES = 20
const MOST_ROOMS = 40

/** Reads a letter as it came in. What makes no sense in it is answered as unknown, and does not hold up the rest. */
export function readLetter(from: unknown): (Omit<Letter, 'asks'> & { asks: [number, Ask | null][] }) | null {
  if (typeof from !== 'object' || from === null) return null
  const { id, secret, device, asks } = from as Record<string, unknown>
  if (!isKey(id) || !isKey(secret) || typeof device !== 'string' || !/^[a-z0-9]{8}$/.test(device) || !Array.isArray(asks) || asks.length > MOST_ASKS) return null
  const read = asks.flatMap((each): [number, Ask | null][] => (Array.isArray(each) && Number.isInteger(each[0]) && each[0] > 0 ? [[each[0], readAsk(each[1])]] : []))
  return { id, secret, device, asks: read }
}

export const newAccount = (lock: string, now: number, day: number): Account => ({ profile: newProfile(now, day), lock, devices: {}, rooms: [], tries: { wrong: 0, until: 0 } })

/** Does everything in a letter that has not been done yet. The account stays the same object if there was nothing to do. */
export function answered(account: Account, { device, asks }: { device: string; asks: readonly [number, Ask | null][] }, now: number, chance: Chance): [Account, Reply] {
  const before = account.devices[device] ?? { n: 0, answers: [], seenAt: now }
  const around: Around = { now, chance, from: 'device' }
  let { profile } = account
  let { n } = before
  const answers = asks.toSorted(([a], [b]) => a - b).map(([number, ask]): [number, Answer] => {
    // It was done already. If its answer is not here any more, the device has read it before.
    if (number <= n) return [number, before.answers.find(([each]) => each === number)?.[1] ?? {}]
    n = number
    if (!ask) return [number, { no: 'unknown' }]
    const [next, answer] = asked(profile, ask, around)
    profile = next
    return [number, answer]
  })
  // A visit that changes nothing is not worth storing.
  const isVisit = profile === account.profile && asks.every(([number, ask]) => number <= before.n || ask?.do === 'hello')
  if (n === before.n || isVisit) return [account, { answers, profile }]
  const devices = { ...account.devices, [device]: { n, answers, seenAt: now } }
  const names = Object.keys(devices)
  if (names.length > MOST_DEVICES) delete devices[names.reduce((oldest, name) => (devices[name].seenAt < devices[oldest].seenAt ? name : oldest))]
  return [{ ...account, profile, devices }, { answers, profile }]
}

/** A game at a table with others. The room has seen it, and keeps its report until it knows that it has arrived. */
export function reported(account: Account, report: string, ask: Ask, now: number): [Account, Answer] {
  if (account.rooms.includes(report)) return [account, {}]
  const [profile, answer] = asked(account.profile, ask, { now, chance: () => 0, from: 'room' })
  return [{ ...account, profile, rooms: [...account.rooms, report].slice(-MOST_ROOMS) }, answer]
}

/** An account as it was stored, in the form it has now. A later version adds here whatever an older one did not have. */
export function upToDate(account: Account): Account {
  const { profile } = account
  const fresh = newProfile(profile.made, profile.board.day)
  return {
    ...account,
    profile: {
      ...fresh, ...profile, version: PROFILE_VERSION, seen: profile.seen ?? '',
      stats: { taroker: { ...newStats(), ...profile.stats.taroker }, warot: { ...newStats(), ...profile.stats.warot } },
    },
  }
}
