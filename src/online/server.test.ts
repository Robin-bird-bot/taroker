import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NEWCOMER } from '../engine/people'
import { Device, tarokerBrain } from './hub.testing'
import type { FromLobby, FromRoom, ToRoom } from './messages'

/*
 * The thin part that belongs to Cloudflare, with a clock and connections made up here. They do what the real ones were
 * seen doing: an alarm can ring a little early, and one that is set again for the very same moment meanwhile never rings.
 */

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}))
vi.stubGlobal('WebSocketRequestResponsePair', class {})

interface Server {
  make(id: string, game: string, settings: unknown): Promise<boolean>
  isPlayedBy(key: string): Promise<boolean>
  webSocketMessage(socket: unknown, data: string): Promise<void>
  webSocketClose(socket: unknown): Promise<void>
  alarm(info?: { scheduledTime: number }): Promise<void>
}

interface List {
  put(id: string, listing: unknown): Promise<void>
  webSocketMessage(socket: unknown, data: string): Promise<void>
}
// Named like this, the app's own type check stays out of the server's folder.
const file = '../../server/index'
const objects = async () => (await import(/* @vite-ignore */ file)) as Record<'Room' | 'Lobby', new (ctx: unknown, env: unknown) => unknown>

/** The object with the list of open tables, and one person who looks at it. */
class Hall {
  list!: List
  saved = new Map<string, unknown>()
  heard: FromLobby[] = []
  private looker = { deserializeAttachment: () => ({ link: 'x', game: 'taroker' }), send: (data: string) => void this.heard.push(JSON.parse(data) as FromLobby) }
  async start() {
    let work: Promise<void> = Promise.resolve()
    const ctx = {
      storage: { get: async (key: string) => structuredClone(this.saved.get(key)), put: async (key: string, value: unknown) => void this.saved.set(key, structuredClone(value)) },
      blockConcurrencyWhile: (todo: () => Promise<void>) => (work = todo()),
      getWebSockets: () => [this.looker],
      setWebSocketAutoResponse: () => {},
    }
    this.list = new (await objects()).Lobby(ctx, {}) as List
    await work
    return this
  }
  say = (message: unknown) => this.list.webSocketMessage(this.looker, JSON.stringify(message))
  /** The tables they see now. */
  get tables() {
    const last = this.heard.findLast(({ type }) => type === 'tables')
    return last?.type === 'tables' ? last.tables : []
  }
}

class Cloud {
  server!: Server
  saved = new Map<string, unknown>()
  sockets: { device: Device; deserializeAttachment(): unknown; serializeAttachment(tag: unknown): void; send(data: string): void; close(): void }[] = []
  rings = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  /** The moment for which an alarm is being answered right now. */
  private ringing: number | null = null
  constructor(
    readonly early: number,
    readonly hall: Hall,
  ) {}

  private setAlarm(time: number) {
    if (time === this.ringing) return
    clearTimeout(this.timer)
    this.timer = setTimeout(async () => {
      this.rings++
      this.ringing = time
      await this.server.alarm({ scheduledTime: time })
      this.ringing = null
    }, Math.max(0, time - this.early - Date.now()))
  }
  /** The object as it is made anew, with nothing but what was saved. */
  async start() {
    let work: Promise<void> = Promise.resolve()
    const ctx = {
      storage: {
        get: async (key: string) => structuredClone(this.saved.get(key)),
        put: async (key: string, value: unknown) => void this.saved.set(key, structuredClone(value)),
        deleteAll: async () => this.saved.clear(),
        setAlarm: async (time: number) => this.setAlarm(time),
        deleteAlarm: async () => clearTimeout(this.timer),
      },
      blockConcurrencyWhile: (todo: () => Promise<void>) => (work = todo()),
      getWebSockets: () => this.sockets,
      setWebSocketAutoResponse: () => {},
      getWebSocketAutoResponseTimestamp: () => null,
      waitUntil: () => {},
    }
    this.server = new (await objects()).Room(ctx, { LOBBY: { getByName: () => this.hall.list } }) as Server
    await work
  }
  join(name: string) {
    const device = new Device(name, { ...NEWCOMER, name }, tarokerBrain(name.length))
    let tag: unknown = { link: name, heardAt: Date.now() }
    const socket = {
      device,
      deserializeAttachment: () => tag,
      serializeAttachment: (next: unknown) => void (tag = next),
      send: (data: string) => {
        const message = JSON.parse(data) as FromRoom
        device.hear(message)
        if (message.type === 'ping') void Promise.resolve().then(() => say({ type: 'pong' }))
      },
      close: () => {},
    }
    const say = (message: ToRoom) => this.server.webSocketMessage(socket, JSON.stringify(message))
    this.sockets.push(socket)
    return { device, say }
  }
}

describe('the server at Cloudflare', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it.each([0, 1, 2, 40])('never leaves anyone waiting for a computer player, also when alarms ring %i ms early', async (early) => {
    const hall = await new Hall().start()
    const cloud = new Cloud(early, hall)
    await cloud.start()
    expect(await cloud.server.make('m4kq7wd2xv', 'taroker', { wins: 1 })).toBe(true)
    const { device, say } = cloud.join('Sam')
    await say({ type: 'hello', person: device.person, key: null, tab: 'tab', version: '' })
    await say({ type: 'password', password: 'Bird' })
    await vi.advanceTimersByTimeAsync(1)
    // The list shows it, and opens it to whoever knows the password. Three tries a second and no more.
    expect(hall.tables).toMatchObject([{ host: { name: 'Sam' }, isLocked: true, size: 4 }])
    const [{ door }] = hall.tables
    for (const password of ['cat', 'bird', 'dog', 'bird']) await hall.say({ type: 'knock', door, password })
    expect(hall.heard.slice(-2)).toEqual([{ type: 'enter', id: 'm4kq7wd2xv' }, { type: 'closed', why: 'password' }])
    await hall.start()
    await vi.advanceTimersByTimeAsync(1000)
    await hall.say({ type: 'knock', door, password: 'bird' })
    expect(hall.heard.at(-1)).toEqual({ type: 'enter', id: 'm4kq7wd2xv' })
    expect(await cloud.server.isPlayedBy(device.key!)).toBe(false)
    await say({ type: 'start' })
    await vi.advanceTimersByTimeAsync(1)
    // From now on it can only be watched, and still not without the password.
    expect(hall.tables).toMatchObject([{ host: { name: 'Sam' }, isLocked: true, isPlayed: true }])
    expect([await cloud.server.isPlayedBy(device.key!), await cloud.server.isPlayedBy('other')]).toEqual([true, false])
    let last = -1
    let longest = 0
    let since = Date.now()
    for (let i = 0; i < 6000 && (device.view as unknown as { phase: string }).phase !== 'gameOver'; i++) {
      if (device.number !== last) {
        last = device.number
        since = Date.now()
        await say({ type: 'shown', number: last })
        const move = device.brain(device.view!)
        if (move) await say({ type: 'action', number: last, action: move })
      }
      // In the middle of it the object is moved to another machine.
      if (i === 300) await cloud.start()
      await vi.advanceTimersByTimeAsync(100)
      longest = Math.max(longest, Date.now() - since)
    }
    expect((device.view as unknown as { phase: string }).phase).toBe('gameOver')
    // At the altar a computer player takes 14 seconds at most.
    expect(longest).toBeLessThan(14_500)
    // An alarm that rings early must not ring again and again until it is time.
    expect(cloud.rings).toBeLessThan(400)
  })
})
