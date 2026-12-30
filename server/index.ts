import { DurableObject } from 'cloudflare:workers'
import type { Game } from '../src/data'
import { CLOSED_FOR_NOW, CODE_LENGTH, CODE_LETTERS, isCode, LARGEST, MOST_A_SECOND, QUIET, type FromRoom } from '../src/online/messages'
import { codeFrom, isGame, newRoom, step, type Input, type Room as RoomState } from '../src/online/room'

/*
 * The thin part that belongs to Cloudflare. The Worker makes rooms and passes connections on. Each room is a Durable Object: it
 * holds the connections, the clock and the storage, and leaves everything else to `src/online/room.ts`.
 * How to put it online: docs/ONLINE.md.
 */

interface Env {
  ASSETS: Fetcher
  ROOM: DurableObjectNamespace<Room>
}

const anySeed = () => crypto.getRandomValues(new Uint32Array(1))[0]
const says = (status: number, text: string) => new Response(text, { status })
/** More connections than any room can need, with some to spare for those that are about to be closed. */
const MOST_CONNECTIONS = 24
/** An alarm set for the very moment that is being answered would never ring. */
const SOON = 20
/** Nothing that lies further ahead is taken for an alarm that rang early. */
const A_LITTLE_EARLY = 1000

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname, host } = new URL(request.url)
    // Only the game itself has any business here, not another page that somebody has open.
    const origin = request.headers.get('Origin')
    if (origin && new URL(origin).host !== host) return says(403, 'Not from here')
    if (pathname === '/api/rooms' && request.method === 'POST') return makeRoom(request, env)
    const code = pathname.replace('/api/rooms/', '')
    if (isCode(code) && request.headers.get('Upgrade') === 'websocket') return env.ROOM.getByName(code).fetch(request)
    return says(404, 'Not found')
  },
}

async function makeRoom(request: Request, env: Env): Promise<Response> {
  const text = await request.text()
  let wanted: { game?: unknown; settings?: unknown } | null = null
  try {
    if (text.length <= LARGEST) wanted = JSON.parse(text)
  } catch {
    // Not something the game would send.
  }
  if (!isGame(wanted?.game)) return says(400, 'Which game?')
  for (let i = 0; i < 20; i++) {
    const code = codeFrom(anySeed(), CODE_LETTERS, CODE_LENGTH)
    if (await env.ROOM.getByName(code).make(code, wanted.game, wanted.settings)) return Response.json({ code })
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
  private counts = new Map<string, { second: number; count: number }>()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // A device can ask whether the line is alive without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
    void ctx.blockConcurrencyWhile(async () => {
      this.room = (await ctx.storage.get<RoomState>('room')) ?? null
      if (this.room) await this.happens({ type: 'awake', links: ctx.getWebSockets().map((socket) => tagOf(socket).link) })
    })
  }

  /** False if there is a room with this code already. */
  async make(code: string, game: Game, settings: unknown): Promise<boolean> {
    if (this.room) return false
    this.room = newRoom(code, game, settings, Date.now())
    await this.ctx.storage.put('room', this.room)
    // Nobody may ever come.
    await this.happens({ type: 'time', quiet: [] })
    return true
  }

  async fetch(): Promise<Response> {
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
    if (typeof data !== 'string' || data.length > LARGEST || this.isTooFast(link, now)) return tell(socket, { type: 'refused', why: 'move', text: 'That was too much at once.' })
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
    this.counts.delete(link)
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
      console.error(this.room?.code, input.type, error)
      if (input.type !== 'message') await storage.setAlarm(Date.now() + 5000)
      return
    }
    const { room, isChanged, send, close, wakeAt } = next
    this.room = room
    if (!room) {
      if (isChanged) await storage.deleteAll()
      await storage.deleteAlarm()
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
  }

  private isTooFast(link: string, now: number): boolean {
    const second = Math.floor(now / 1000)
    const before = this.counts.get(link)
    const count = before?.second === second ? before.count + 1 : 1
    this.counts.set(link, { second, count })
    return count > MOST_A_SECOND
  }
  private async versionNow(): Promise<string> {
    if (this.version === null) {
      const page = await (await this.env.ASSETS.fetch('https://assets.local/')).text()
      this.version = page.match(/assets\/(index-[\w-]+)\.js/)?.[1] ?? ''
    }
    return this.version
  }
}

function tell(socket: ServerSocket | undefined, message: FromRoom) {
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
