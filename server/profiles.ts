import { DurableObject } from 'cloudflare:workers'
import type { Game } from '../src/data'
import type { Somebody, Stand } from '../src/profile/friends'
import type { Person } from '../src/engine/people'
import { answered, newAccount, reported, upToDate, type Account, type Reply } from '../src/profile/account'
import { bringsOf, type Brings } from '../src/profile/brings'
import { dressed } from '../src/profile/colors'
import { pagesOf } from '../src/profile/page'
import type { Answer, Ask } from '../src/profile/profile'
import { Lines, MOST_LINES, SIGNED_OUT, type Presence, type Socket, type Tag } from '../src/profile/line'
import { tellFriend, type PushTools } from '../src/profile/push'
import { lockOf } from '../src/profile/safe'
import { LINE, type Home } from '../src/profile/signing'
import { Pace, shut, tell } from './sockets'
import type { Base } from '../src/online/base'

/*
 * Profiles, as far as they belong to Cloudflare: each is a Durable Object of its own, found by a long random number. It stores
 * everything in one piece, so that a purchase is kept with all its cards or not at all. What happens in it is in `src/profile/`,
 * and who may use it is decided before anybody comes here: `src/profile/signing.ts`.
 */

export interface ProfileEnv {
  PROFILE: DurableObjectNamespace<Profile>
  CODE: DurableObjectNamespace<Code>
  DB: Base
  /** Made by `npm run secrets`, and known to nobody. */
  SAFE?: string
  /** The same for notifications. */
  PUSH?: string
}

/** Who opens a line, from the Worker to the profile. */
export const WHO = 'X-Who'
/** What an app says about itself is short, and it does not say much. */
const LONGEST_WORD = 500
const MOST_WORDS = 10
const OPEN = 1

export const pushFrom = (env: ProfileEnv): PushTools => ({ db: env.DB, secret: env.PUSH, fetch: (address, letter) => fetch(address, { ...letter, signal: AbortSignal.timeout(8_000) }), now: Date.now() })

/** From 0 up to, but not including, 1, from real luck. */
const chance = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296
const today = (now: number) => Math.floor(now / 864e5)

export class Profile extends DurableObject<ProfileEnv> implements Home {
  private account: Account | null = null
  /** The open apps of this profile, and what its friends hear. */
  private readonly lines = new Lines({
    db: this.env.DB,
    sockets: () => this.ctx.getWebSockets().filter((socket) => socket.readyState === OPEN && !this.closing.has(socket)).map((socket) => this.lineOn(socket)),
    other: (id) => this.env.PROFILE.getByName(id),
    load: () => this.ctx.storage.get<Presence>('presence'),
    save: (presence) => void this.ctx.storage.put('presence', presence),
    wakeAt: (time) => void this.ctx.storage.setAlarm(time),
    now: () => Date.now(),
    // The friend does not wait for it.
    missed: (to, username) => this.ctx.waitUntil(tellFriend(pushFrom(this.env), to, username).catch(() => {})),
  })
  private readonly closing = new WeakSet<WebSocket>()
  private readonly pace = new Pace(MOST_WORDS)

  constructor(ctx: DurableObjectState, env: ProfileEnv) {
    super(ctx, env)
    // An app can ask whether the line is alive without waking anybody.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
    void ctx.blockConcurrencyWhile(async () => {
      const stored = await ctx.storage.get<Account>('account')
      this.account = stored ? upToDate(stored) : null
    })
  }
  /** Nothing that came of it is told to anybody before it is stored: Cloudflare holds every answer back until then. */
  private keep(account: Account) {
    if (account === this.account) return
    this.account = account
    void this.ctx.storage.put('account', account)
  }

  async isNew(): Promise<boolean> {
    return this.account === null
  }
  async isOpenedBy(secret: string): Promise<boolean> {
    const lock = await lockOf(secret)
    if (!this.account) this.keep(newAccount(lock, Date.now(), today(Date.now())))
    return this.account!.lock === lock
  }
  /** What a device asks for that may use this profile. */
  async answer(letter: Parameters<Home['answer']>[0], username: string | null): Promise<Reply> {
    if (!this.account) this.keep(newAccount('', Date.now(), today(Date.now())))
    if (username && this.account!.username !== username) this.keep({ ...this.account!, username })
    const [next, reply] = answered(this.account!, letter, Date.now(), chance)
    this.keep(next)
    return reply
  }
  async page() {
    return this.account && pagesOf(this.account.profile, true)
  }
  async dressed(person: Person): Promise<Person> {
    return dressed(person, this.account?.profile ?? { colors: [], color: null })
  }

  // ---------- Who is online ----------

  private lineOn(socket: ServerSocket): Socket {
    const { ctx } = this
    return {
      get tag() {
        return socket.deserializeAttachment() as Tag
      },
      keep: (tag) => socket.serializeAttachment(tag),
      say: (message) => tell(socket, message),
      heardAt: () => Math.max((socket.deserializeAttachment() as Tag).at, ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? 0),
      close: (code) => {
        this.closing.add(socket)
        shut(socket, code)
      },
    }
  }
  /** One more app is open. Who it is has been found out before it gets here: `server/index.ts`. */
  async fetch(request: Request): Promise<Response> {
    const who = JSON.parse(request.headers.get(WHO)!) as Pick<Tag, 'id' | 'username' | 'device'>
    const now = Date.now()
    const open = this.ctx.getWebSockets().map((socket) => ({ socket, at: (socket.deserializeAttachment() as Tag).at })).sort((a, b) => a.at - b.at)
    for (const { socket } of open.slice(0, Math.max(0, open.length + 1 - MOST_LINES))) this.lineOn(socket).close(SIGNED_OUT)
    const { 0: theirs, 1: ours } = new WebSocketPair()
    this.ctx.acceptWebSocket(ours)
    ours.serializeAttachment({ ...who, doing: null, isLooking: false, at: now, lookers: [] } satisfies Tag)
    return new Response(null, { status: 101, webSocket: theirs, headers: { 'Sec-WebSocket-Protocol': LINE } })
  }
  async webSocketMessage(socket: ServerSocket, data: string | ArrayBuffer) {
    if (typeof data !== 'string' || data.length > LONGEST_WORD || this.pace.isTooFast((socket.deserializeAttachment() as Tag).device, Date.now())) return
    let message: unknown = null
    try {
      message = JSON.parse(data)
    } catch {
      return
    }
    await this.lines.message(this.lineOn(socket), message)
  }
  async webSocketClose(socket: ServerSocket) {
    this.closing.add(socket)
    const line = this.lineOn(socket)
    shut(socket)
    await this.lines.closed(line)
  }
  webSocketError = (socket: ServerSocket) => this.webSocketClose(socket)
  async alarm() {
    await this.lines.alarm()
  }

  // Other profiles can only call what is written as a method.
  async greeted(by: Somebody & Stand, to: string) {
    return this.lines.greeted(by, to)
  }
  async left(by: Somebody & Stand) {
    return this.lines.left(by)
  }
  async looked(by: string | null) {
    return this.lines.looked(by)
  }
  async told(about: Somebody & Stand) {
    return this.lines.told(about)
  }
  async refreshed() {
    return this.lines.refreshed()
  }
  async invited(from: Somebody, game: Game, room: string) {
    return this.lines.invited(from, game, room)
  }
  async roomNow() {
    return this.lines.roomNow()
  }
  async signedOut(device: string) {
    this.lines.signedOut(device)
  }

  /** From a room: a game somebody has played there. Null if there is no such profile, so that the room can forget it. */
  async report(report: string, ask: Ask): Promise<{ answer: Answer } | null> {
    if (!this.account) return null
    const [next, answer] = reported(this.account, report, ask, Date.now())
    this.keep(next)
    return { answer }
  }
  /** From a room: the deck somebody plays with, if it is ready, and the looks of their cards. Null if there is no such profile. */
  async brings(game: Game): Promise<Brings | null> {
    return this.account && { ...bringsOf(this.account.profile, game), ...(this.account.username && { username: this.account.username }) }
  }
}

/** Codes for another device, from before A 1.0. None is made any more, and Cloudflare would throw away more than these with the class. */
export class Code extends DurableObject<ProfileEnv> {
  async alarm() {
    await this.ctx.storage.deleteAll()
  }
}
