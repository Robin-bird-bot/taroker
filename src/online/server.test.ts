import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NEWCOMER } from '../engine/people'
import { Device, tarokerBrain } from './hub.testing'
import type { FromRoom, ToRoom } from './messages'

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
  make(code: string, game: string, settings: unknown): Promise<boolean>
  webSocketMessage(socket: unknown, data: string): Promise<void>
  webSocketClose(socket: unknown): Promise<void>
  alarm(info?: { scheduledTime: number }): Promise<void>
}

class Cloud {
  server!: Server
  saved = new Map<string, unknown>()
  sockets: { device: Device; deserializeAttachment(): unknown; serializeAttachment(tag: unknown): void; send(data: string): void; close(): void }[] = []
  rings = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  /** The moment for which an alarm is being answered right now. */
  private ringing: number | null = null
  constructor(readonly early: number) {}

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
    // Named like this, the app's own type check stays out of the server's folder.
    const file = '../../server/index'
    const { Room } = (await import(/* @vite-ignore */ file)) as { Room: new (ctx: unknown, env: unknown) => Server }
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
    }
    this.server = new Room(ctx, {})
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
    const cloud = new Cloud(early)
    await cloud.start()
    expect(await cloud.server.make('BCDF', 'taroker', { wins: 1 })).toBe(true)
    const { device, say } = cloud.join('Sam')
    await say({ type: 'hello', person: device.person, key: null, tab: 'tab', version: '' })
    await say({ type: 'start' })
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
    expect(longest).toBeLessThan(10_000)
    // An alarm that rings early must not ring again and again until it is time.
    expect(cloud.rings).toBeLessThan(400)
  })
})
