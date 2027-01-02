import type { Base } from '../online/base'
import { readPerson, type Person } from '../engine/people'
import type { FromLobby } from '../online/messages'
import { isKey, LONGEST_LETTER, readLetter, type Reply } from './account'
import type { Pages } from './page'
import { friendsAt, type Near } from './friends'
import { movePush, newsFor, publicKey, setPush } from './push'
import { newRecovery, readRecovery } from './recovery'
import { anyKey, isSame, lockOf, safeWith, type Safe } from './safe'
import { cleared, counted, FOR_A_NAME, FOR_AN_ADDRESS, uncounted } from './tries'
import { isReserved, isUsername } from './usernames'

/*
 * Who may use which profile: everything under /api/profile. A device has one long random key, in a cookie that no script can
 * read, and the database knows which profiles it opens. What is in a profile is kept elsewhere, see `Home`. docs/PROFILES.md
 */

/** Where a profile's own things are. */
export interface Home extends Near {
  /** Nobody has ever used it. */
  isNew(): Promise<boolean>
  /** With the secret from before A 1.0. Somebody new becomes its owner. */
  isOpenedBy(secret: string): Promise<boolean>
  answer(letter: NonNullable<ReturnType<typeof readLetter>>, username: string | null): Promise<Reply>
  /** What others see of it. */
  page(): Promise<Pages | null>
  /** Somebody with the special colours that this profile owns. */
  dressed(person: Person): Promise<Person>
  /** Another passcode: only this device stays. */
  signedOut(device: string): Promise<void>
}
export interface Tools {
  db: Base
  /** The server's secret. Without it nobody can choose a passcode or use one. Everything else goes on. */
  secret: string | undefined
  /** The key for notifications. Without it there are none. */
  push?: string | undefined
  /** The next new week has to be announced at this time, or earlier. */
  wakeBy?(time: number): Promise<void>
  home(id: string): Home
  /** Knocks at a table, wherever it is on the list. */
  visit(room: string, password: unknown): Promise<FromLobby>
  now?: number
}

/** How many profiles one device holds. */
export const MOST_HERE = 3
/** As long as a browser keeps a cookie at most. */
const COOKIE_DAYS = 400
const LONGEST_SETTINGS = 4000
const DAY = 864e5

/** A profile as its own device sees it. */
export interface Mine {
  id: string
  username: string | null
  isAlwaysAsked: boolean
  face: Person | null
  settings: unknown
}
/** Somebody else's profile page. */
export interface OtherPage {
  username: string | null
  face: Person | null
  /** Null: they have never played. */
  pages: Pages | null
}
export type No = 'taken' | 'name' | 'passcode' | 'wrong' | 'locked' | 'full' | 'has' | 'closed'
/** What everything here answers that can go wrong. `until`: as long as it is locked. */
export type Refusal = { no: No; until?: number }

interface Row {
  profile: string
  username: string | null
  salt: string | null
  passcode: string | null
  recovery: string | null
  always_ask: number
  old_key: number
  face: string | null
  settings: string | null
}

const says = (status: number, text: string) => new Response(text, { status })
const parsed = (text: string | null): unknown => {
  try {
    return JSON.parse(text ?? 'null')
  } catch {
    return null
  }
}
const isSecure = (request: Request) => new URL(request.url).protocol === 'https:'
/** Only over a safe connection can it have the name that no other page may set. On this computer alone there is none. */
const cookieName = (request: Request) => (isSecure(request) ? '__Host-profiles' : 'profiles')
function keyIn(request: Request): string | null {
  const key = request.headers.get('Cookie')?.split(/;\s*/).find((each) => each.startsWith(`${cookieName(request)}=`))?.split('=')[1]
  return key && /^[0-9a-f]{64}$/.test(key) ? key : null
}
const cookieFor = (request: Request, key: string) => `${cookieName(request)}=${key}; Path=/; Max-Age=${COOKIE_DAYS * 86400}; HttpOnly; SameSite=Strict${isSecure(request) ? '; Secure' : ''}`

export async function profilesAt(path: string, request: Request, tools: Tools): Promise<Response> {
  const text = await request.text()
  const from = text.length <= LONGEST_LETTER ? parsed(text) : null
  if (typeof from !== 'object' || from === null) return says(400, 'Not a letter')
  const key = keyIn(request)
  const desk = new Desk(tools, key ?? anyKey(), key !== null, request.headers.get('CF-Connecting-IP') ?? '')
  const answer = await desk.does(path, from as Record<string, unknown>)
  if (answer instanceof Response) return answer
  const reply = Response.json(answer)
  // Renewed with everything that is about who somebody is, which happens at every visit.
  if (path !== '') reply.headers.set('Set-Cookie', cookieFor(request, desk.key))
  return reply
}
/** Whoever sends a report, if this device is signed in. */
export async function usernameOf(request: Request, db: Base, profile: string): Promise<string | null> {
  const key = keyIn(request)
  if (!key) return null
  return (await db.prepare('SELECT username FROM devices JOIN people USING (profile) WHERE key = ?1 AND profile = ?2').bind(await lockOf(key), profile).first<{ username: string | null }>())?.username ?? null
}

/**
 * A device wants to hear from its profile. Which one it is stands where a connection names its kind, and not in the address,
 * because addresses are written down in many places.
 */
export async function lineOf(request: Request, tools: Tools): Promise<{ id: string; username: string; device: string } | null> {
  const key = keyIn(request)
  const [kind, id = '', pass = ''] = (request.headers.get('Sec-WebSocket-Protocol') ?? '').split(/,\s*/)
  if (!key || kind !== LINE) return null
  return new Desk(tools, key, true, '').line(id, pass)
}
/** What a line to a profile is called. */
export const LINE = 'profile'

/** One question of one device. */
class Desk {
  private readonly db: Base
  private readonly now: number
  private device = ''

  constructor(
    private readonly tools: Tools,
    readonly key: string,
    /** Whether the device brought its key along, or has just got one. */
    private readonly isKnown: boolean,
    private readonly address: string,
  ) {
    this.db = tools.db
    this.now = tools.now ?? Date.now()
  }
  private get safe(): Safe {
    return safeWith(this.tools.secret!)
  }

  async does(path: string, from: Record<string, unknown>): Promise<Response | object> {
    this.device = await lockOf(this.key)
    if (path === '') return this.letter(from)
    if (path === '/here') return this.here(from)
    if (path === '/free') return isUsername(from.username) ? this.isFree(from.username) : { no: 'name' }
    if (path === '/face') return this.face(from)
    if (path === '/page') return this.page(from)
    if (path.startsWith('/push/')) return this.push(path.slice('/push'.length), from)
    if (path.startsWith('/friends/')) return this.friends(path.slice('/friends'.length), from)
    if (!this.tools.secret) return says(503, 'There are no passcodes here yet')
    if (path === '/username') return this.username(from)
    if (path === '/sign-in') return this.signIn(from)
    if (path === '/recover') return this.recover(from)
    if (path === '/open') return this.open(from)
    if (path === '/passcode') return this.newPasscode(from)
    if (path === '/recovery') return this.showRecovery(from)
    if (path === '/always') return this.always(from)
    return says(404, 'Not found')
  }

  // ---------- Who is here ----------

  private async mine(): Promise<Mine[]> {
    if (!this.isKnown) return []
    const { results } = await this.db.prepare('SELECT people.*, devices.seen FROM devices JOIN people USING (profile) WHERE key = ?1 ORDER BY devices.at, profile').bind(this.device).run<Row & { seen: number }>()
    const today = Math.floor(this.now / DAY)
    if (results.some(({ seen }) => seen !== today)) await this.db.prepare('UPDATE devices SET seen = ?2 WHERE key = ?1').bind(this.device, today).run()
    return results.map(mineOf)
  }
  /** What a device asks first: which profiles it has. `bring`: those it had before there were cookies, or a new one it has made up. `drop`: an empty one that nobody needs. */
  private async here({ bring, drop }: Record<string, unknown>) {
    // One that never got a name makes room for somebody who has come to this device.
    if (this.isKnown && isKey(drop)) await this.db.batch([['devices', 'key'], ['pushes', 'device']].map(([table, device]) => this.db.prepare(`DELETE FROM ${table} WHERE ${device} = ?1 AND profile = ?2 AND profile IN (SELECT profile FROM people WHERE username IS NULL)`).bind(this.device, drop)))
    const list = await this.mine()
    for (const one of Array.isArray(bring) ? bring.slice(0, MOST_HERE) : []) {
      const { id, secret } = (one ?? {}) as Record<string, unknown>
      if (!isKey(id) || list.length >= MOST_HERE || list.some((each) => each.id === id)) continue
      const row = await this.rowOf(id)
      const home = this.tools.home(id)
      const isTheirs = isKey(secret) ? (!row || row.old_key === 1) && (await home.isOpenedBy(secret)) : !row && (await home.isNew())
      if (!isTheirs) continue
      await this.db.batch([this.newRow(id, isKey(secret)), this.signedIn(id)])
      list.push(mineOf((await this.rowOf(id))!))
    }
    return { profiles: list, isKnown: this.isKnown }
  }
  private rowOf = (id: string) => this.db.prepare('SELECT * FROM people WHERE profile = ?1').bind(id).first<Row>()
  /** One that never had a secret cannot be opened with one later. */
  private newRow = (id: string, hasSecret: boolean) => this.db.prepare('INSERT INTO people (profile, old_key, made) VALUES (?1, ?2, ?3) ON CONFLICT DO NOTHING').bind(id, hasSecret ? 1 : 0, this.now)
  private signedIn = (id: string) => this.db.prepare('INSERT INTO devices (key, profile, at, seen) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO NOTHING').bind(this.device, id, this.now, Math.floor(this.now / DAY))

  /** The profile somebody wants to do something with, if this device may. Who is always asked has to have opened it. */
  private async opened({ id, pass }: Record<string, unknown>, isOpen = true): Promise<Row | null> {
    if (!this.isKnown || !isKey(id)) return null
    const row = await this.db.prepare('SELECT people.* FROM devices JOIN people USING (profile) WHERE key = ?1 AND profile = ?2').bind(this.device, id).first<Row>()
    if (!row || !isOpen || row.always_ask === 0) return row
    return this.tools.secret && typeof pass === 'string' && isSame(pass, await this.passOf(row)) ? row : null
  }
  /** What a device gets for the right passcode when it is always asked. It ends with the next new passcode. */
  private passOf = (row: Row) => this.safe.mark('pass', this.device, row.profile, row.passcode ?? '')

  /** What a profile is asked to do. */
  private async letter(from: Record<string, unknown>) {
    const letter = readLetter(from)
    if (!letter) return says(400, 'Not a letter')
    const row = await this.opened(from)
    if (row) return this.tools.home(letter.id).answer(letter, row.username)
    // An app that is still open from before A 1.0.
    if (!letter.secret) return says(403, 'Not yours')
    const known = await this.rowOf(letter.id)
    if (known && (known.old_key === 0 || known.always_ask === 1)) return says(403, 'Not yours')
    return (await this.tools.home(letter.id).isOpenedBy(letter.secret)) ? this.tools.home(letter.id).answer(letter, known?.username ?? null) : says(403, 'Not yours')
  }
  /** How somebody looks now, and their settings. */
  private async face(from: Record<string, unknown>) {
    const row = await this.opened(from)
    if (!row) return says(403, 'Not yours')
    const face = JSON.stringify(await this.tools.home(row.profile).dressed(readPerson(from.person)))
    const settings = JSON.stringify(from.settings ?? null)
    const kept = settings.length <= LONGEST_SETTINGS ? settings : row.settings
    if (face !== row.face || kept !== row.settings) await this.db.prepare('UPDATE people SET face = ?2, settings = ?3 WHERE profile = ?1').bind(row.profile, face, kept).run()
    return {}
  }

  /** Somebody's profile page, without anything they hide. */
  private async page({ username }: Record<string, unknown>) {
    const row = this.isKnown && isUsername(username) ? await this.db.prepare('SELECT * FROM people WHERE username = ?1').bind(username).first<Row>() : null
    if (!row) return { no: 'wrong' }
    const home = this.tools.home(row.profile)
    const { face } = mineOf(row)
    return { username: row.username, face: face && (await home.dressed(readPerson(face))), pages: await home.page() } satisfies OtherPage
  }

  private async friends(path: string, from: Record<string, unknown>) {
    const row = await this.opened(from)
    // Only somebody with a username can be found.
    if (!row?.username) return says(403, 'Not yours')
    const { db, home, visit } = this.tools
    return (await friendsAt(path, from, { ...row, username: row.username }, { db, home, visit, now: this.now })) ?? says(404, 'Not found')
  }
  /** Notifications on this device. Only the first needs a profile: what is new, and where the device lives, belongs to the device. */
  private async push(path: string, from: Record<string, unknown>) {
    const { db, push: key, wakeBy } = this.tools
    if (!key) return says(503, 'There are no notifications here yet')
    if (path === '/key') return { key: publicKey(key) }
    if (!this.isKnown) return says(403, 'Not yours')
    if (path === '/news') return { news: await newsFor(db, this.device, this.now) }
    if (path === '/moved') return (await movePush(db, this.device, from), {})
    if (path !== '/set') return says(404, 'Not found')
    const row = await this.opened(from)
    if (!row) return says(403, 'Not yours')
    const next = await setPush({ db, now: this.now }, this.device, row.profile, from)
    if (next !== null) await wakeBy?.(next)
    return {}
  }
  /** Whoever opens a line to their profile, if this device may. */
  async line(id: string, pass: string): Promise<{ id: string; username: string; device: string } | null> {
    this.device = await lockOf(this.key)
    const row = await this.opened({ id, pass })
    return row?.username ? { id: row.profile, username: row.username, device: this.device } : null
  }

  // ---------- Usernames and passcodes ----------

  private async isFree(username: string) {
    const isTaken = isReserved(username) || (await this.db.prepare('SELECT 1 FROM people WHERE username = ?1').bind(username).first()) !== null
    return isTaken ? { no: 'taken' } : {}
  }
  private marked = (profile: string, salt: string, passcode: string) => this.safe.mark('passcode', salt, profile, passcode)
  private newCode = () => newRecovery(crypto.getRandomValues(new Uint32Array(3)))

  /** A username and a passcode for a profile that has none yet. */
  private async username({ id, username, passcode }: Record<string, unknown>) {
    if (!isUsername(username)) return { no: 'name' }
    if (!isPasscode(passcode)) return { no: 'passcode' }
    if (isReserved(username)) return { no: 'taken' }
    const row = await this.opened({ id })
    if (!row) return says(403, 'Not yours')
    if (row.username) return { no: 'has' }
    const salt = anyKey()
    const recovery = this.newCode()
    // Two at the same moment: the database lets only one of them have it.
    const { results } = await this.db
      .prepare('UPDATE OR IGNORE people SET username = ?2, salt = ?3, passcode = ?4, recovery = ?5 WHERE profile = ?1 AND username IS NULL RETURNING profile')
      .bind(row.profile, username, salt, await this.marked(row.profile, salt, passcode), await this.safe.seal(recovery, row.profile))
      .run()
    return results.length > 0 ? { recovery } : { no: 'taken' }
  }

  /**
   * Somebody says who they are. Whether there is no such username or the passcode is wrong: it takes the same steps and gets the
   * same answer. `isRight` is only asked when the try counts.
   */
  private async tried(kind: 'passcode' | 'recovery', username: string, isRight: (row: Row) => Promise<boolean>): Promise<Row | Refusal> {
    const name = `${kind} ${username}`
    const address = `address ${await this.safe.mark('address', this.address)}`
    const where = await counted(this.db, address, FOR_AN_ADDRESS, this.now)
    if (!where.may) return { no: 'locked', until: where.until }
    const who = await counted(this.db, name, FOR_A_NAME, this.now)
    if (!who.may) return { no: 'locked', until: who.until }
    const row = await this.db.prepare('SELECT * FROM people WHERE username = ?1').bind(username).first<Row>()
    const isTheirs = await isRight(row ?? NOBODY)
    if (row && isTheirs) {
      await this.db.batch([cleared(this.db, name), uncounted(this.db, address, FOR_AN_ADDRESS)])
      return row
    }
    const until = Math.max(who.until, where.until)
    return until > 0 ? { no: 'locked', until } : { no: 'wrong' }
  }
  private fits = async (row: Row, passcode: string) => isSame(await this.marked(row.profile, row.salt ?? '', passcode), row.passcode ?? '')

  /** Brings a profile to this device. */
  private async signIn({ username, passcode }: Record<string, unknown>) {
    if (!isUsername(username) || !isPasscode(passcode)) return { no: 'wrong' }
    const row = await this.tried('passcode', username, (one) => this.fits(one, passcode))
    return 'no' in row ? row : this.comesIn(row)
  }
  private async comesIn(row: Row) {
    const list = await this.mine()
    if (!list.some(({ id }) => id === row.profile)) {
      if (list.length >= MOST_HERE) return { no: 'full' }
      await this.signedIn(row.profile).run()
    }
    return { profile: mineOf(row), pass: row.always_ask === 1 ? await this.passOf(row) : null }
  }
  /** For who is always asked. It has its own count for each device, so nobody else can lock them out of it. */
  private async open({ id, passcode }: Record<string, unknown>) {
    const row = await this.opened({ id }, false)
    if (!row) return says(403, 'Not yours')
    if (!isPasscode(passcode)) return { no: 'wrong' }
    const isRight = await this.triedHere(row, passcode)
    return 'no' in isRight ? isRight : { pass: await this.passOf(row) }
  }
  private async triedHere(row: Row, passcode: string): Promise<Refusal | { yes: true }> {
    const what = `device ${this.device} ${row.profile}`
    const { may, until } = await counted(this.db, what, FOR_A_NAME, this.now)
    if (!may) return { no: 'locked', until }
    if (!(await this.fits(row, passcode))) return until > 0 ? { no: 'locked', until } : { no: 'wrong' }
    await cleared(this.db, what).run()
    return { yes: true }
  }

  /** Another passcode signs out every other device. */
  private async changed(row: Row, passcode: string, recovery: string | null): Promise<Row> {
    const salt = anyKey()
    const mark = await this.marked(row.profile, salt, passcode)
    await this.db.batch([
      this.db.prepare('UPDATE people SET salt = ?2, passcode = ?3, recovery = coalesce(?4, recovery), old_key = 0 WHERE profile = ?1').bind(row.profile, salt, mark, recovery && (await this.safe.seal(recovery, row.profile))),
      this.db.prepare('DELETE FROM devices WHERE profile = ?1 AND key <> ?2').bind(row.profile, this.device),
      this.db.prepare('DELETE FROM pushes WHERE profile = ?1 AND device <> ?2').bind(row.profile, this.device),
      this.db.prepare('DELETE FROM resets WHERE username = ?1').bind(row.username),
      cleared(this.db, `passcode ${row.username}`),
    ])
    await this.tools.home(row.profile).signedOut(this.device)
    return { ...row, salt, passcode: mark }
  }
  private async newPasscode(from: Record<string, unknown>) {
    const row = await this.opened(from)
    if (!row?.username) return says(403, 'Not yours')
    if (!isPasscode(from.passcode)) return { no: 'passcode' }
    // Who is always asked has not proved anything by being signed in.
    if (row.always_ask === 1) {
      if (!isPasscode(from.old)) return { no: 'wrong' }
      const isRight = await this.triedHere(row, from.old)
      if ('no' in isRight) return isRight
    }
    const next = await this.changed(row, from.passcode, null)
    return { pass: row.always_ask === 1 ? await this.passOf(next) : null }
  }
  private async showRecovery(from: Record<string, unknown>) {
    const row = await this.opened(from)
    if (!row?.recovery) return says(403, 'Not yours')
    const recovery = await this.safe.open(row.recovery, row.profile)
    return recovery ? { recovery } : says(503, 'It cannot be read')
  }
  /** Without a passcode the code is only looked at. With one it is used up. */
  private async recover({ username, code: typed, passcode }: Record<string, unknown>) {
    const code = readRecovery(typed)
    if (!isUsername(username) || !code) return { no: 'wrong' }
    const isUsed = passcode !== undefined
    if (isUsed && !isPasscode(passcode)) return { no: 'passcode' }
    const row = await this.tried('recovery', username, async (one) => {
      const own = readRecovery(await this.safe.open(one.recovery ?? '', one.profile))
      const reset = await this.db.prepare('SELECT code FROM resets WHERE username = ?1 AND until > ?2').bind(username, this.now).first<{ code: string }>()
      const isReset = isSame(await lockOf(`${username} ${code}`), reset?.code ?? '')
      return isSame(code, own ?? '') || isReset
    })
    if ('no' in row) return row
    if (!isUsed) return {}
    const list = await this.mine()
    if (list.length >= MOST_HERE && !list.some(({ id }) => id === row.profile)) return { no: 'full' }
    const recovery = this.newCode()
    return { ...(await this.comesIn(await this.changed(row, passcode as string, recovery))), recovery }
  }
  private async always(from: Record<string, unknown>) {
    const row = await this.opened(from)
    if (!row?.username) return says(403, 'Not yours')
    const isOn = from.isOn === true
    await this.db.prepare('UPDATE people SET always_ask = ?2 WHERE profile = ?1').bind(row.profile, isOn ? 1 : 0).run()
    return { pass: isOn ? await this.passOf(row) : null }
  }
}

/** Looked at in place of somebody who does not exist, so that it takes as long. */
const NOBODY: Row = { profile: '', username: null, salt: '', passcode: '', recovery: 'AAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', always_ask: 0, old_key: 0, face: null, settings: null }
const isPasscode = (value: unknown): value is string => typeof value === 'string' && /^\d{6}$/.test(value)
const mineOf = ({ profile, username, always_ask, face, settings }: Row): Mine => ({ id: profile, username, isAlwaysAsked: always_ask === 1, face: face ? (parsed(face) as Person) : null, settings: parsed(settings) })
