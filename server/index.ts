import { DurableObject } from 'cloudflare:workers'
import type { Game } from '../src/data'
import { readBadMove, type BadMove } from '../src/online/badMoves'
import { EMPTY, knock, put, tablesOf, type Lobby as LobbyState } from '../src/online/lobby'
import { CLOSED_FOR_NOW, ID_LENGTH, ID_LETTERS, isRoomId, LARGEST, MOST_A_SECOND, QUIET, type FromLobby, type FromRoom } from '../src/online/messages'
import { isGame, isInGame, lettersFrom, newRoom, step, type Debt, type Input, type Listing, type Room as RoomState } from '../src/online/room'
import { upToDate } from '../src/online/upToDate'
import { moving, newHome } from './moved'
import { profiles, type ProfileEnv } from './profiles'

export { Code, Profile } from './profiles'

/*
 * The thin part that belongs to Cloudflare. The Worker makes rooms and passes connections on. Each room is a Durable Object: it
 * holds the connections, the clock and the storage, and leaves everything else to `src/online/room.ts`. One more object, the
 * lobby, holds the list of open tables: `src/online/lobby.ts`. What people own is in `profiles.ts`.
 * How to put it online: docs/ONLINE.md.
 */

interface Env extends ProfileEnv {
  ASSETS: Fetcher
  ROOM: DurableObjectNamespace<Room>
  LOBBY: DurableObjectNamespace<Lobby>
  /** Bad moves of computer players that somebody has pointed at, until `npm run badmoves` fetches them. */
  BAD_MOVES: KVNamespace
}

const anySeed = () => crypto.getRandomValues(new Uint32Array(1))[0]
const says = (status: number, text: string) => new Response(text, { status })
/** More connections than any room can need, with some to spare for those that are about to be closed. */
const MOST_CONNECTIONS = 24
/** An alarm set for the very moment that is being answered would never ring. */
const SOON = 20
/** How long a game waits that could not be passed on, in a room that is gone. */
const TRY_AGAIN = 60_000
/** Nothing that lies further ahead is taken for an alarm that rang early. */
const A_LITTLE_EARLY = 1000

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname, host } = new URL(request.url)
    if (!pathname.startsWith('/api/')) {
      const home = newHome(request)
      return home ? moving(home) : env.ASSETS.fetch(request)
    }
    // Only the game itself has any business here, not another page that somebody has open.
    const origin = request.headers.get('Origin')
    if (origin && new URL(origin).host !== host) return says(403, 'Not from here')
    if (pathname === '/api/rooms' && request.method === 'POST') return makeRoom(request, env)
    if (pathname === '/api/badmoves' && request.method === 'POST') return takeBadMove(request, env)
    if (/^\/api\/profile(\/|$)/.test(pathname) && request.method === 'POST') return profiles(pathname.slice('/api/profile'.length), request, env)
    const isLine = request.headers.get('Upgrade') === 'websocket'
    const id = pathname.replace('/api/rooms/', '')
    if (isRoomId(id) && isLine) return env.ROOM.getByName(id).fetch(request)
    if (isRoomId(id) && request.method === 'POST') return Response.json({ isYours: await env.ROOM.getByName(id).isPlayedBy(await request.text()) })
    if (isGame(pathname.replace('/api/tables/', '')) && isLine) return lobbyOf(env).fetch(request)
    return says(404, 'Not found')
  },
}

/** There is only one, for both games. */
const lobbyOf = (env: Env) => env.LOBBY.getByName('lobby')

/** In letters: the whole position, also of a tournament for eight. */
const LARGEST_BAD_MOVE = 1_500_000
/** So many in an hour are enough, for everybody together who comes by here. */
const MOST_BAD_MOVES = 60
let lately = { hour: 0, count: 0 }
/** They are only ever read by whoever owns the game, and forgotten after some months. */
async function keepBadMove(one: BadMove, env: Env): Promise<boolean> {
  const hour = Math.floor(Date.now() / 3_600_000)
  lately = { hour, count: lately.hour === hour ? lately.count + 1 : 1 }
  if (lately.count > MOST_BAD_MOVES) return false
  await env.BAD_MOVES.put(`${one.at.replace(/[^0-9T-]/g, '-')} ${crypto.randomUUID().slice(0, 8)}`, JSON.stringify(one), { expirationTtl: 120 * 24 * 60 * 60 })
  return true
}
/** From somebody who plays alone. */
async function takeBadMove(request: Request, env: Env): Promise<Response> {
  const text = await request.text()
  let one: BadMove | null = null
  try {
    if (text.length <= LARGEST_BAD_MOVE) one = readBadMove(JSON.parse(text))
  } catch {
    // Not something the game would send.
  }
  if (!one) return says(400, 'Not a move')
  return (await keepBadMove(one, env)) ? Response.json({ isKept: true }) : says(429, 'That was too much at once')
}

async function makeRoom(request: Request, env: Env): Promise<Response> {
  const text = await request.text()
  let wanted: { game?: unknown; settings?: unknown; bots?: unknown; mode?: unknown } | null = null
  try {
    if (text.length <= LARGEST) wanted = JSON.parse(text)
  } catch {
    // Not something the game would send.
  }
  if (!isGame(wanted?.game)) return says(400, 'Which game?')
  for (let i = 0; i < 3; i++) {
    const id = `${lettersFrom(anySeed(), ID_LETTERS, ID_LENGTH / 2)}${lettersFrom(anySeed(), ID_LETTERS, ID_LENGTH / 2)}`
    if (await env.ROOM.getByName(id).make(id, wanted.game, wanted.settings, wanted.bots, wanted.mode)) return Response.json({ id })
  }
  return says(503, 'No room is free')
}

/** What each connection carries with it, also while the room sleeps. */
interface Tag {
  link: string
  heardAt: number
}
const tagOf = (socket: ServerSocket) => socket.deserializeAttachment() as Tag

export class Room extends DurableObject<Env> {
  private room: RoomState | null = null
  private wakeAt: number | null = null
  /** Which version of the app is online: the name of its main file, which changes with every one. */
  private version: string | null = null
  /** How many messages came from each connection in this second. */
  private readonly pace = new Pace()
  /** Games that profiles have not heard of yet. They are kept until each of them has, also when the room itself is gone. */
  private debts: Debt[] = []
  private isPaying = false
  /** What the lobby was last told. Undefined after a sleep, so that it hears it once more. */
  private listed: string | undefined

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // A device can ask whether the line is alive without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
    void ctx.blockConcurrencyWhile(async () => {
      const stored = await ctx.storage.get<RoomState>('room')
      this.room = stored ? upToDate(stored) : null
      this.debts = (await ctx.storage.get<Debt[]>('debts')) ?? []
      if (this.room) await this.happens({ type: 'awake', links: ctx.getWebSockets().map((socket) => tagOf(socket).link) })
    })
  }

  /** False if there is a room with this name already. */
  async make(id: string, game: Game, settings: unknown, bots?: unknown, mode?: unknown): Promise<boolean> {
    if (this.room) return false
    this.room = newRoom(id, game, settings, Date.now(), anySeed(), bots, mode)
    await this.ctx.storage.put('room', this.room)
    // Nobody may ever come.
    await this.happens({ type: 'time', quiet: [] })
    return true
  }

  /** Whether whoever has this key is in the middle of a game here. */
  async isPlayedBy(key: string): Promise<boolean> {
    return this.room !== null && isInGame(this.room, key)
  }

  async fetch(request: Request): Promise<Response> {
    // Whoever still finds this table on the list is told that it is gone, and so is the list.
    if (!this.room) this.list(new URL(request.url).pathname.split('/').at(-1)!, null)
    if (this.ctx.getWebSockets().length >= MOST_CONNECTIONS) return says(503, 'Too many connections')
    const { 0: theirs, 1: ours } = new WebSocketPair()
    this.ctx.acceptWebSocket(ours)
    ours.serializeAttachment({ link: crypto.randomUUID(), heardAt: Date.now() } satisfies Tag)
    return new Response(null, { status: 101, webSocket: theirs })
  }

  async webSocketMessage(socket: ServerSocket, data: string | ArrayBuffer) {
    const { link } = tagOf(socket)
    const now = Date.now()
    socket.serializeAttachment({ link, heardAt: now } satisfies Tag)
    if (typeof data !== 'string' || data.length > LARGEST || this.pace.isTooFast(link, now)) return tell(socket, { type: 'refused', why: 'move', text: 'That was too much at once.' })
    let message: unknown = null
    try {
      message = JSON.parse(data)
    } catch {
      return
    }
    const { type, version } = (message ?? {}) as { type?: unknown; version?: unknown }
    if (type === 'hello' && version && version !== (await this.versionNow())) return tell(socket, { type: 'refused', why: 'version', text: this.version! })
    await this.happens({ type: 'message', link, message })
  }
  async webSocketClose(socket: ServerSocket) {
    const { link } = tagOf(socket)
    this.pace.forget(link)
    await this.happens({ type: 'closed', link })
  }
  webSocketError = (socket: ServerSocket) => this.webSocketClose(socket)

  async alarm(info?: { scheduledTime: number }) {
    // It can ring a few milliseconds early. What it was set for is due all the same, or the room would only set it again
    // for that moment, and it never rings twice for the same one.
    const clock = Date.now()
    const due = Number(info?.scheduledTime ?? this.wakeAt ?? 0)
    const now = due > clock && due < clock + A_LITTLE_EARLY ? due : clock
    this.wakeAt = null
    if (!this.room) return this.pay()
    const heardAt = (socket: ServerSocket) => Math.max(tagOf(socket).heardAt, this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? 0)
    const quiet = this.ctx.getWebSockets().map((socket) => ({ link: tagOf(socket).link, heardAt: heardAt(socket) })).filter((each) => now - each.heardAt > QUIET)
    await this.happens({ type: 'time', quiet }, now)
  }

  /** Hands something that happened to the room, and does what it says. */
  private async happens(input: Input, now = Date.now()) {
    const { storage } = this.ctx
    let next
    try {
      next = step(this.room, input, now, { seed: anySeed(), key: crypto.randomUUID() })
    } catch (error) {
      // Then it has not happened. The room is as it was, and looks again in a moment.
      console.error(this.room?.id, input.type, error)
      if (input.type !== 'message') await storage.setAlarm(Date.now() + 5000)
      return
    }
    const { room, isChanged, send, close, wakeAt, listing, reports = [], debts = [], lookups = [] } = next
    for (const one of reports) this.ctx.waitUntil(this.versionNow().then((version) => keepBadMove({ ...one, version }, this.env)).catch((error: unknown) => console.error(this.room?.id, 'bad move', error)))
    const id = this.room?.id
    this.room = room
    // In the same moment as the room, so that either both are stored or neither.
    if (debts.length > 0) void storage.put('debts', (this.debts = [...this.debts, ...debts]))
    if (!room) {
      if (isChanged) await (this.debts.length > 0 ? storage.delete('room') : storage.deleteAll())
      if (this.debts.length === 0) await storage.deleteAlarm()
      this.wakeAt = null
    } else {
      // Nothing is sent before this is safe.
      if (isChanged) void storage.put('room', room)
      if (wakeAt !== null && wakeAt !== this.wakeAt) {
        this.wakeAt = wakeAt
        void storage.setAlarm(Math.max(wakeAt, now + SOON))
      }
    }
    const sockets = new Map(this.ctx.getWebSockets().map((socket) => [tagOf(socket).link, socket]))
    for (const { link, message } of send) tell(sockets.get(link), message)
    for (const { link, code } of close) shut(sockets.get(link), code)
    if (id) this.list(id, listing)
    if (this.debts.length > 0) this.ctx.waitUntil(this.pay())
    if (room) for (const { key, profile } of lookups) this.ctx.waitUntil(this.ask(key, profile, room.game))
  }
  /** Asks a profile what somebody brings to this table. */
  private async ask(key: string, profile: string, game: Game) {
    const brings = await this.env.PROFILE.getByName(profile).brings(game).catch((error: unknown) => {
      console.error(this.room?.id, 'brings', error)
      return null
    })
    await this.happens({ type: 'brings', key, brings })
  }
  /** Tells each profile what somebody has done here. What does not arrive is tried again with the next thing that happens. */
  private async pay() {
    if (this.isPaying) return
    this.isPaying = true
    try {
      for (let debt = this.debts[0]; debt; debt = this.debts[0]) {
        const { report, profile, played, key } = debt
        const done = await this.env.PROFILE.getByName(profile).report(report, { do: 'played', played })
        this.debts = this.debts.filter((each) => each !== debt)
        void this.ctx.storage.put('debts', this.debts)
        if (done && this.room) await this.happens({ type: 'paid', report, key, answer: done.answer })
      }
      if (!this.room) await this.ctx.storage.deleteAll()
    } catch (error) {
      console.error(this.room?.id, 'profile', error)
      // Without a room nothing else would ever happen here.
      if (!this.room) await this.ctx.storage.setAlarm(Date.now() + TRY_AGAIN)
    } finally {
      this.isPaying = false
    }
  }
  /** Tells the lobby how this table stands on the list, if that has changed. */
  private list(id: string, listing: Listing | null) {
    const now = JSON.stringify(listing)
    if (now === this.listed) return
    this.listed = now
    this.ctx.waitUntil(
      lobbyOf(this.env).put(id, listing).catch((error: unknown) => {
        console.error(id, 'lobby', error)
        // It hears it with the next thing that happens here.
        if (this.listed === now) this.listed = undefined
      }),
    )
  }

  private async versionNow(): Promise<string> {
    if (this.version === null) {
      const page = await (await this.env.ASSETS.fetch('https://assets.local/')).text()
      this.version = page.match(/assets\/(index-[\w-]+)\.js/)?.[1] ?? ''
    }
    return this.version
  }
}

/** The list of open tables, and everyone who is looking at it. */
export class Lobby extends DurableObject<Env> {
  private tables: LobbyState = EMPTY
  private readonly pace = new Pace(MOST_KNOCKS)

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
    void ctx.blockConcurrencyWhile(async () => void (this.tables = (await ctx.storage.get<LobbyState>('tables')) ?? EMPTY))
  }

  /** From a room. */
  async put(id: string, listing: Listing | null) {
    const before = this.tables
    this.tables = put(before, id, listing, Date.now(), crypto.randomUUID())
    if (this.tables === before) return
    void this.ctx.storage.put('tables', this.tables)
    for (const socket of this.ctx.getWebSockets()) {
      const { game } = socket.deserializeAttachment() as Looker
      const tables = tablesOf(this.tables, game)
      if (JSON.stringify(tables) !== JSON.stringify(tablesOf(before, game))) tell(socket, { type: 'tables', tables })
    }
  }

  async fetch(request: Request): Promise<Response> {
    const game = new URL(request.url).pathname.split('/').at(-1) as Game
    if (this.ctx.getWebSockets().length >= MOST_LOOKERS) return says(503, 'Too many connections')
    const { 0: theirs, 1: ours } = new WebSocketPair()
    this.ctx.acceptWebSocket(ours)
    ours.serializeAttachment({ link: crypto.randomUUID(), game } satisfies Looker)
    tell(ours, { type: 'tables', tables: tablesOf(this.tables, game) })
    return new Response(null, { status: 101, webSocket: theirs })
  }

  async webSocketMessage(socket: ServerSocket, data: string | ArrayBuffer) {
    const { link } = socket.deserializeAttachment() as Looker
    if (typeof data !== 'string' || data.length > LARGEST || this.pace.isTooFast(link, Date.now())) return
    try {
      const { type, door, password } = (JSON.parse(data) ?? {}) as { type?: unknown; door?: unknown; password?: unknown }
      if (type === 'knock') tell(socket, knock(this.tables, door, password))
    } catch {
      // Not something the game would send.
    }
  }
  async webSocketClose(socket: ServerSocket) {
    this.pace.forget((socket.deserializeAttachment() as Looker).link)
    shut(socket)
  }
  webSocketError = (socket: ServerSocket) => this.webSocketClose(socket)
}
interface Looker {
  link: string
  game: Game
}
const MOST_LOOKERS = 500
/** Nobody finds out a password by trying them all. */
const MOST_KNOCKS = 3

/** How many messages came from each connection in this second. */
class Pace {
  private counts = new Map<string, { second: number; count: number }>()
  constructor(private readonly most = MOST_A_SECOND) {}
  isTooFast(link: string, now: number): boolean {
    const second = Math.floor(now / 1000)
    const before = this.counts.get(link)
    const count = before?.second === second ? before.count + 1 : 1
    this.counts.set(link, { second, count })
    return count > this.most
  }
  forget(link: string) {
    this.counts.delete(link)
  }
}

function tell(socket: ServerSocket | undefined, message: FromRoom | FromLobby) {
  try {
    socket?.send(JSON.stringify(message))
  } catch {
    // It has just gone. The room hears of that by itself.
  }
}
function shut(socket: ServerSocket | undefined, code: number = CLOSED_FOR_NOW) {
  try {
    socket?.close(code)
  } catch {
    // Closed already.
  }
}
