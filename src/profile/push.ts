import type { Base } from '../online/base'
import type { Person } from '../engine/people'
import { sundayOf } from './bounties'
import { faceOf } from './friends'

/*
 * Notifications: on Sunday for the new week, and when a friend comes online. What is sent to a browser's maker is empty. The
 * device then asks here what there is, with its own key. docs/PROFILES.md, "Notifications"
 */

export interface PushTools {
  db: Base
  /** The secret made by `npm run secrets`. Without it nothing is sent. */
  secret: string | undefined
  /** Sends a letter into the world. */
  fetch(address: string, letter: RequestInit): Promise<{ status: number }>
  now: number
}
/** What a device is to show. */
export type News = { kind: 'week' } | { kind: 'friend'; username: string; face: Person | null }

const MINUTE = 60_000
const DAY = 864e5
/** The same friend is announced once in so long. */
export const FRIEND_AGAIN = 4 * 60 * MINUTE
/** That somebody is online is old news after that. */
const FRIEND_LASTS = 15 * MINUTE
const WEEK_LASTS = 12 * 60 * MINUTE
/** At what time on a Sunday, by the clock of the device. */
const MORNING = 10 * 60 * MINUTE
/** So many at once. Cloudflare lets one request ask for 50 things. */
export const A_GROUP = 20
/** Between two groups. */
const BREATH = 5_000
/** Two letters can arrive close together. What the first one has fetched is then shown by both, in the same place. */
const JUST_READ = 60_000

// ---------- Where things may be sent ----------

/** The makers of browsers. Nobody can have the server send something anywhere else. */
const MAKERS = [/^fcm\.googleapis\.com$/, /^(?:[\w-]+\.)+push\.services\.mozilla\.com$/, /^(?:[\w-]+\.)*push\.apple\.com$/, /^(?:[\w-]+\.)+notify\.windows\.com$/]
export function isPushAddress(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 1000) return false
  try {
    const { protocol, hostname, port, username, password } = new URL(value)
    return protocol === 'https:' && port === '' && username === '' && password === '' && MAKERS.some((maker) => maker.test(hostname))
  } catch {
    return false
  }
}

// ---------- Who is sending ----------

const toBytes = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0))
const toText = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
/** The secret is the three numbers of a key, with dots between them. The first two are no secret. */
const partsOf = (secret: string) => secret.split('.') as [x: string, y: string, d: string]
/** What a browser has to be told when it is asked for an address. */
export function publicKey(secret: string): string {
  const [x, y] = partsOf(secret).map(toBytes)
  return toText(new Uint8Array([4, ...x, ...y]))
}
/** Who can be asked if something is wrong with what is sent. */
const SENDER = 'https://multiplayer.taroker.workers.dev'
/** Good for half a day, and the same one for everybody with this maker. */
const LASTS = 12 * 60 * MINUTE
const passes = new Map<string, { pass: string; until: number }>()
export async function passFor(secret: string, address: string, now: number): Promise<string> {
  const { origin } = new URL(address)
  const key = `${origin} ${secret.length} ${publicKey(secret)}`
  const known = passes.get(key)
  if (known && known.until > now + 60 * MINUTE) return known.pass
  const until = now + LASTS
  const [x, y, d] = partsOf(secret)
  const write = (value: object) => toText(new TextEncoder().encode(JSON.stringify(value)))
  const words = `${write({ typ: 'JWT', alg: 'ES256' })}.${write({ aud: origin, exp: Math.floor(until / 1000), sub: SENDER })}`
  const own = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const mark = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, own, new TextEncoder().encode(words))
  const pass = `vapid t=${words}.${toText(new Uint8Array(mark))}, k=${publicKey(secret)}`
  passes.set(key, { pass, until })
  return pass
}

/** An empty letter. `gone`: nobody lives there any more. */
async function ring({ secret, fetch, now }: PushTools, address: string, lasts: number): Promise<'sent' | 'gone' | 'failed'> {
  try {
    const { status } = await fetch(address, { method: 'POST', headers: { Authorization: await passFor(secret!, address, now), TTL: String(lasts / 1000), Urgency: 'normal', 'Content-Length': '0' } })
    return status === 404 || status === 410 ? 'gone' : status < 300 ? 'sent' : 'failed'
  } catch {
    return 'failed'
  }
}
const forgotten = (db: Base, address: string) => db.prepare('DELETE FROM pushes WHERE address = ?1').bind(address)
const noted = (db: Base, device: string, profile: string, kind: News['kind'], who: string, now: number) =>
  db.prepare('INSERT INTO news (device, profile, kind, who, at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT DO UPDATE SET at = ?5, read = NULL').bind(device, profile, kind, who, now)

// ---------- A new week ----------

/** The next Sunday morning after `now`. `zone`: minutes from their clock to the one of the world, as browsers say it. */
export function nextWeek(now: number, zone: number): number {
  const here = now - zone * MINUTE
  const sunday = sundayOf(Math.floor(here / DAY)) * DAY + MORNING
  return (sunday > here ? sunday : sunday + 7 * DAY) + zone * MINUTE
}
/** Tells the next group of those whose Sunday has begun. Gives back when it has to be done again. Null: nobody is waiting. */
export async function tellWeek(tools: PushTools): Promise<number | null> {
  const { db, now, secret } = tools
  if (!secret) return null
  const { results } = await db.prepare('SELECT device, profile, address, zone, week FROM pushes WHERE week <= ?1 ORDER BY week LIMIT ?2').bind(now, A_GROUP).run<{ device: string; profile: string; address: string; zone: number; week: number }>()
  if (results.length > 0) {
    // First it is settled when each of them comes next, so that nobody is told twice if this is cut short.
    await db.batch(results.flatMap(({ device, profile, zone }) => [
      db.prepare('UPDATE pushes SET week = ?3 WHERE device = ?1 AND profile = ?2').bind(device, profile, nextWeek(now, zone)),
      noted(db, device, profile, 'week', '', now),
    ]))
    // Two profiles on one device are told once. Whoever should have been told long ago is left in peace.
    const addresses = [...new Set(results.filter(({ week }) => week > now - WEEK_LASTS).map(({ address }) => address))]
    const gone = (await Promise.all(addresses.map(async (address) => ((await ring(tools, address, WEEK_LASTS)) === 'gone' ? address : null)))).filter((address) => address !== null)
    if (gone.length > 0) await db.batch(gone.map((address) => forgotten(db, address)))
  }
  const next = (await db.prepare('SELECT min(week) AS week FROM pushes').first<{ week: number | null }>())?.week ?? null
  return next === null ? null : Math.max(next, now + BREATH)
}

// ---------- A friend ----------

/** A friend of `profile` has come online, and nobody has the game open there. */
export async function tellFriend(tools: PushTools, profile: string, username: string): Promise<void> {
  const { db, now, secret } = tools
  if (!secret) return
  const { results } = await db
    .prepare(`SELECT pushes.device, pushes.address, people.profile AS who FROM pushes
      JOIN people ON people.username = ?2
      JOIN friends ON friends.profile = pushes.profile AND friends.other = people.profile AND friends.state = 'friends' AND friends.bell = 1
      WHERE pushes.profile = ?1 AND pushes.friends = 1
      AND NOT EXISTS (SELECT 1 FROM news WHERE news.profile = ?1 AND news.device = pushes.device AND news.kind = 'friend' AND news.who = people.profile AND news.at > ?3)`)
    .bind(profile, username, now - FRIEND_AGAIN)
    .run<{ device: string; address: string; who: string }>()
  if (results.length === 0) return
  await db.batch(results.map(({ device, who }) => noted(db, device, profile, 'friend', who, now)))
  const ends = await Promise.all(results.map(async ({ address }) => ({ address, end: await ring(tools, address, FRIEND_LASTS) })))
  const gone = ends.filter(({ end }) => end === 'gone')
  if (gone.length > 0) await db.batch(gone.map(({ address }) => forgotten(db, address)))
}

// ---------- What a device asks ----------

/** What this device is told about a profile. Returns when the next week has to be announced, if anything has changed about that. */
export async function setPush({ db, now }: Pick<PushTools, 'db' | 'now'>, device: string, profile: string, from: Record<string, unknown>): Promise<number | null> {
  const { address, week, friends, zone } = from
  if (!isPushAddress(address) || (week !== true && friends !== true)) {
    await db.prepare('DELETE FROM pushes WHERE device = ?1 AND profile = ?2').bind(device, profile).run()
    return null
  }
  const minutes = typeof zone === 'number' && Number.isInteger(zone) && Math.abs(zone) <= 14 * 60 ? zone : 0
  const next = week === true ? nextWeek(now, minutes) : null
  await db
    .prepare('INSERT INTO pushes (device, profile, address, week, friends, zone) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT DO UPDATE SET address = ?3, week = ?4, friends = ?5, zone = ?6')
    .bind(device, profile, address, next, friends === true ? 1 : 0, minutes)
    .run()
  return next
}
/** The browser has given the device another address. */
export async function movePush(db: Base, device: string, { old, address }: Record<string, unknown>): Promise<void> {
  if (isPushAddress(address) && typeof old === 'string') await db.prepare('UPDATE pushes SET address = ?3 WHERE device = ?1 AND address = ?2').bind(device, old, address).run()
}
/** What is new for this device, for all its profiles. Each thing is given out once. */
export async function newsFor(db: Base, device: string, now: number): Promise<News[]> {
  const { results } = await db
    .prepare(`SELECT news.kind, people.username, people.face FROM news LEFT JOIN people ON people.profile = news.who
      WHERE news.device = ?1 AND (news.read IS NULL OR news.read > ?2) AND news.at > CASE news.kind WHEN 'week' THEN ?3 ELSE ?4 END ORDER BY news.at`)
    .bind(device, now - JUST_READ, now - WEEK_LASTS, now - FRIEND_LASTS)
    .run<{ kind: News['kind']; username: string | null; face: string | null }>()
  await db.prepare('UPDATE news SET read = ?2 WHERE device = ?1 AND read IS NULL').bind(device, now).run()
  const all = results.flatMap(({ kind, username, face }): News[] => (kind === 'week' ? [{ kind }] : username ? [{ kind: 'friend', username, face: faceOf(face) }] : []))
  // Two profiles here can know the same people, and have the same week.
  return all.filter((one, i) => all.findIndex((each) => each.kind === one.kind && (each.kind === 'week' || one.kind === 'week' || each.username === one.username)) === i)
}
