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
const objects = async () => (await import(/* @vite-ignore */ file)) as Record<'Room' | 'Lobby' | 'Profile' | 'Code', new (ctx: unknown, env: unknown) => unknown>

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

/** Profiles and codes, each an object of its own with nothing but its own storage. */
class Vault {
  saved = new Map<string, Map<string, unknown>>()
  writes = 0
  isDown = false
  private made = new Map<string, unknown>()
  async get(kind: 'Profile' | 'Code', name: string) {
    if (this.isDown) throw new Error('No connection')
    const key = `${kind} ${name}`
    if (!this.made.has(key)) {
      const saved = this.saved.get(key) ?? new Map<string, unknown>()
      this.saved.set(key, saved)
      let work: Promise<void> = Promise.resolve()
      const ctx = {
        storage: {
          get: async (at: string) => structuredClone(saved.get(at)),
          put: async (at: string, value: unknown) => {
            this.writes++
            saved.set(at, structuredClone(value))
          },
          deleteAll: async () => saved.clear(),
          setAlarm: async () => {},
          deleteAlarm: async () => {},
        },
        blockConcurrencyWhile: (todo: () => Promise<void>) => (work = todo()),
        waitUntil: () => {},
      }
      this.made.set(key, new (await objects())[kind](ctx, this.env))
      await work
    }
    return this.made.get(key) as Record<string, (...args: unknown[]) => Promise<unknown>>
  }
  /** As after a while without a visitor: only what was stored is left. */
  sleep = () => this.made.clear()
  private space = (kind: 'Profile' | 'Code') => ({
    getByName: (name: string) => new Proxy({}, { get: (_, method: string) => async (...args: unknown[]) => structuredClone(await (await this.get(kind, name))[method](...structuredClone(args))) }),
  })
  env = { PROFILE: this.space('Profile'), CODE: this.space('Code') }
}

class Cloud {
  vault = new Vault()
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
        delete: async (key: string) => this.saved.delete(key),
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
    this.server = new (await objects()).Room(ctx, { LOBBY: { getByName: () => this.hall.list }, ...this.vault.env }) as Server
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

describe('profiles at Cloudflare', () => {
  beforeEach(() => vi.useFakeTimers({ now: Date.UTC(2027, 0, 5, 12) }))
  afterEach(() => vi.useRealTimers())
  const key = (letter: string) => letter.repeat(32)
  const today = () => Math.floor(Date.now() / 864e5)
  const moved = '../../server/profiles'
  /** Something the app asks for, as it arrives at the Worker. */
  async function ask(vault: Vault, path: string, body: unknown) {
    const { profiles } = (await import(/* @vite-ignore */ moved)) as { profiles(path: string, request: Request, env: unknown): Promise<Response> }
    const response = await profiles(path, new Request('https://example.com', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }), vault.env)
    return { status: response.status, body: response.ok ? ((await response.json()) as Record<string, never>) : null }
  }
  const letter = (who: string, asks: unknown[] = [[1, { do: 'hello', day: today() }]], device = 'aaaaaaaa') => ({ id: key(who), secret: key('s'), device, asks })

  it('makes a profile for the first who comes, and opens it to nobody else', async () => {
    const vault = new Vault()
    const first = await ask(vault, '', letter('a'))
    expect(first.body).toMatchObject({ answers: [[1, {}]], profile: { tickets: 100, earned: 0 } })
    expect((await ask(vault, '', { ...letter('a'), secret: key('x') })).status).toBe(403)
    expect(JSON.stringify([...vault.saved.get(`Profile ${key('a')}`)!.values()])).not.toContain(key('s'))
    for (const wrong of ['', 'x', '[]', '{}', 'null', { ...letter('a'), id: 'short' }]) expect((await ask(vault, '', wrong)).status).toBe(400)
    expect((await ask(vault, '/nothing', letter('a'))).status).toBe(404)
  })
  it('keeps a purchase with all its cards, and a visit that changes nothing is not stored', async () => {
    const vault = new Vault()
    await ask(vault, '', letter('a'))
    const before = vault.writes
    await ask(vault, '', letter('a', [[2, { do: 'hello', day: today() }]]))
    await ask(vault, '', letter('a', []))
    expect(vault.writes).toBe(before)
    const bought = await ask(vault, '', letter('a', [[3, { do: 'buy', pack: 'ritual', day: today() }]]))
    expect(vault.writes).toBe(before + 1)
    vault.sleep()
    // The answer never arrived, so it asks again. It is the same one.
    expect((await ask(vault, '', letter('a', [[3, { do: 'buy', pack: 'ritual', day: today() }]]))).body).toEqual(bought.body)
    expect(bought.body).toMatchObject({ profile: { tickets: 20 } })
    expect(vault.writes).toBe(before + 1)
  })

  it('a code lets another device in, once, and says first what it would lose', async () => {
    const vault = new Vault()
    await ask(vault, '', letter('a', [[1, { do: 'buy', pack: 'ritual', day: today() }]]))
    await ask(vault, '', letter('b'))
    const { body } = await ask(vault, '/code', { ...letter('a'), person: { name: 'Sam' } })
    const { code } = body as unknown as { code: string; until: number }
    expect(code).toMatch(/^[A-Z]{8}$/)
    const typed = `${code.slice(0, 4).toLowerCase()} ${code.slice(4)}`
    const look = await ask(vault, '/join', { ...letter('b'), code: typed })
    expect(look.body).toEqual({ yours: { tickets: 100, cards: 0, decks: 0, colors: 0, rounds: 0 }, theirs: { tickets: 20, cards: 5, decks: 0, colors: 0, rounds: 0 } })
    expect(JSON.stringify(look.body)).not.toContain(key('a'))
    expect((await ask(vault, '/join', { ...letter('a'), code })).body).toEqual({ no: 'same' })
    expect((await ask(vault, '/join', { ...letter('b'), code, take: true })).body).toEqual({ id: key('a'), secret: key('s'), person: { name: 'Sam' } })
    expect((await ask(vault, '/join', { ...letter('b'), code, take: true })).body).toEqual({ no: 'wrong' })
    // Both are on the same profile now, each with numbers of its own.
    const second = await ask(vault, '', letter('a', [[1, { do: 'buy', pack: 'ritual', day: today() }]], 'bbbbbbbb'))
    expect(second.body).toMatchObject({ answers: [[1, { no: 'poor' }]], profile: { tickets: 20 } })
  })
  it('a code is good for ten minutes', async () => {
    const vault = new Vault()
    await ask(vault, '', letter('a'))
    const { body } = await ask(vault, '/code', letter('a'))
    const { code } = body as unknown as { code: string }
    await vi.advanceTimersByTimeAsync(10 * 60_000 - 1)
    expect((await ask(vault, '/join', { ...letter('b'), code })).body).toHaveProperty('theirs')
    await vi.advanceTimersByTimeAsync(1)
    expect((await ask(vault, '/join', { ...letter('b'), code, take: true })).body).toEqual({ no: 'wrong' })
  })
  it('after five wrong ones there is a pause of a minute', async () => {
    const vault = new Vault()
    await ask(vault, '', letter('a'))
    const { body } = await ask(vault, '/code', letter('a'))
    const { code } = body as unknown as { code: string }
    const wrong = () => ask(vault, '/join', { ...letter('b'), code: 'ABCDEFGH' === code ? 'HGFEDCBA' : 'ABCDEFGH' })
    for (let i = 0; i < 4; i++) expect((await wrong()).body).toEqual({ no: 'wrong' })
    const until = Date.now() + 60_000
    expect((await wrong()).body).toEqual({ no: 'pause', until })
    expect((await ask(vault, '/join', { ...letter('b'), code })).body).toEqual({ no: 'pause', until })
    await vi.advanceTimersByTimeAsync(60_000)
    expect((await ask(vault, '/join', { ...letter('b'), code })).body).toHaveProperty('theirs')
  })

  it('a game at a table reaches the profile, also if that could not be reached at first', async () => {
    const cloud = new Cloud(0, await new Hall().start())
    await cloud.start()
    await ask(cloud.vault, '', letter('a'))
    await cloud.server.make('m4kq7wd2xv', 'taroker', { wins: 1 })
    const { device, say } = cloud.join('Sam')
    await say({ type: 'hello', person: device.person, key: null, tab: 'tab', version: '', profile: key('a'), zone: 0 })
    await say({ type: 'start' })
    cloud.vault.isDown = true
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    for (let i = 0; i < 6000 && (device.view as unknown as { phase: string } | null)?.phase !== 'gameOver'; i++) {
      await say({ type: 'shown', number: device.number })
      const move = device.view && device.acted < device.number ? device.brain(device.view) : null
      if (move) {
        device.acted = device.number
        await say({ type: 'action', number: device.number, action: move })
      }
      await vi.advanceTimersByTimeAsync(300)
    }
    expect((device.view as unknown as { phase: string }).phase).toBe('gameOver')
    await vi.advanceTimersByTimeAsync(1000)
    expect(device.earned).toBeNull()
    expect(cloud.saved.get('debts')).toHaveLength(1)
    // The object is made anew, and everybody leaves. The debt outlives even the room.
    await cloud.start()
    await say({ type: 'leave' })
    await vi.advanceTimersByTimeAsync(1000)
    expect(cloud.saved.has('room')).toBe(false)
    expect(cloud.saved.get('debts')).toHaveLength(1)
    cloud.vault.isDown = false
    await vi.advanceTimersByTimeAsync(61_000)
    expect(cloud.saved.size).toBe(0)
    quiet.mockRestore()
    const { body } = await ask(cloud.vault, '', letter('a', []))
    const { tickets, earned, stats } = (body as unknown as { profile: { tickets: number; earned: number; stats: { taroker: { bots: { games: number[] } } } } }).profile
    expect(tickets).toBe(100 + earned)
    expect(earned).toBeGreaterThanOrEqual(10)
    expect(stats.taroker.bots.games[0] + stats.taroker.bots.games[1]).toBe(1)
  })
})
