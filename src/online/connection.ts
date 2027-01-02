import type { Game } from '../data'
import type { Person } from '../engine/people'
import type { Reaction } from '../engine/reactions'
import type { Answer } from '../profile/profile'
import type { KeptMove } from './badMoves'
import { CLOSED_FOR_GOOD, type FromRoom, type Refusal, type RoomNews, type ToRoom } from './messages'

/*
 * The app's side of a room: one connection that comes back by itself. It knows nothing of screens or games. Whatever is
 * different from one place to another, such as the real network, comes in from outside.
 */

/** As much of a WebSocket as is needed here. */
export interface Line {
  send(text: string): void
  close(): void
  onopen: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: ((event: { code: number }) => void) | null
}
export interface Device {
  dial(id: string): Line
  person(): Person
  /** One window, as opposed to another on the same device. */
  tab: string
  version: string
  /** Whether it looks for bad moves of computer players. */
  tests?(): boolean
  /** Where what is earned here goes. */
  account?(): { profile: string; zone: number } | null
  /** The secret of the seat it has or had in a room. */
  keyFor(id: string): string | null
  keepKey(id: string, key: string): void
}

/** What this device sees of a game, whole. */
export interface Sight {
  /** Goes up with everything that happens. Every move names the one it was made for. */
  number: number
  /** Which game in this room. */
  game: number
  view: { log: unknown[] }
  /** What is left of your time, in milliseconds, if it was running already. */
  left: number | null
  /** The first one after the connection came about, or came back. */
  isFresh: boolean
}
/** `lost`: it was there, and tries to come back. */
export type Status = 'joining' | 'here' | 'lost' | 'refused' | 'left'

export interface Listener {
  onChange(): void
  onSight(sight: Sight): void
  /** Somebody else raises these places of their hand. */
  onRaised?(seat: number, places: number[]): void
  /** The last moves of the computer players, which were asked for. */
  onMoves?(moves: KeptMove[]): void
  /** A computer player says something. */
  onReaction?(reaction: Reaction): void
  /** The profile has heard of this game. */
  onEarned?(game: number, answer: Answer): void
  /** A move or a change was not allowed. */
  onRefused(text?: string): void
}

/** The first try is made at once, and then one after another. */
export const RETRY = 2_500
/** A connection that has not come about by then never will. */
const SLOW = 7_000
/** The room says something every ten seconds while it is awake. After so long without a word the line is tested, and then given up. */
const LOOK_EVERY = 4_000
const SILENT = 14_000
const DEAD = 22_000
/** How long an answer may take when the page has just come back into view. */
const AT_ONCE = 2_500

export class Connection {
  status: Status = 'joining'
  why: Refusal | null = null
  news: RoomNews | null = null
  /** Which game is played there, if that is all there is to know. */
  game: Game | null = null
  /** Only a host knows it. */
  password = ''
  you = -1
  private line: Line | null = null
  private sight: Sight | null = null
  private isFresh = true
  private tries = 0
  private heardAt = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private watch: ReturnType<typeof setInterval> | undefined

  constructor(
    readonly id: string,
    private readonly device: Device,
    private readonly listener: Listener,
  ) {
    this.dial()
  }

  /** They are at the table, but without a seat. */
  get isWatching(): boolean {
    return this.news !== null && this.you < 0
  }
  /** False while there is no connection. Nothing is kept for later: by then it might mean something else. */
  say(message: ToRoom): boolean {
    if (this.status !== 'here') return false
    this.line!.send(JSON.stringify(message))
    return true
  }
  leave() {
    this.say({ type: 'leave' })
    this.end('left')
  }
  /** The page is in view again, or the network is back. After a sleep a line often only looks alive. */
  wake() {
    if (this.status === 'lost' || this.status === 'joining') return this.dial()
    if (this.status !== 'here') return
    const asked = Date.now()
    this.line!.send('ping')
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.heardAt < asked && this.lose(), AT_ONCE)
  }

  /** The page goes out of sight, perhaps for good. The room should know at once. */
  rest() {
    if (this.status !== 'here' && this.status !== 'joining' && this.status !== 'lost') return
    this.hangUp()
    if (this.status === 'here') this.become('lost')
  }

  private dial() {
    this.hangUp()
    const { device, id } = this
    const line = device.dial(id)
    this.line = line
    this.isFresh = true
    this.timer = setTimeout(() => this.lose(), SLOW)
    const isThis = () => this.line === line
    line.onopen = () => {
      if (isThis()) line.send(JSON.stringify({ type: 'hello', person: device.person(), key: device.keyFor(id), tab: device.tab, version: device.version, ...(this.isWatching && { watch: true }), ...(device.tests?.() && { tests: true }), ...device.account?.() } satisfies ToRoom))
    }
    line.onmessage = ({ data }) => {
      if (isThis()) this.hear(String(data))
    }
    line.onclose = ({ code: reason }) => {
      if (!isThis()) return
      if (reason === CLOSED_FOR_GOOD) this.end('refused')
      else this.lose()
    }
  }
  private hangUp() {
    clearTimeout(this.timer)
    clearInterval(this.watch)
    const { line } = this
    this.line = null
    line?.close()
  }
  private lose() {
    this.hangUp()
    if (this.status === 'here') this.become('lost')
    this.timer = setTimeout(() => this.dial(), this.tries++ === 0 ? 0 : RETRY)
  }
  private end(status: Status) {
    this.hangUp()
    this.become(status)
  }
  private become(status: Status) {
    if (this.status === status) return
    this.status = status
    this.listener.onChange()
  }

  private hear(text: string) {
    this.heardAt = Date.now()
    if (text === 'pong') return
    const message = JSON.parse(text) as FromRoom
    switch (message.type) {
      case 'room': {
        const { room, you, key, password = '' } = message
        clearTimeout(this.timer)
        this.device.keepKey(this.id, key)
        Object.assign(this, { news: room, game: room.game, you, password, status: 'here', tries: 0 })
        if (this.isFresh) {
          clearInterval(this.watch)
          this.watch = setInterval(() => this.look(), LOOK_EVERY)
        }
        // Without a game nothing else is coming.
        if (room.table === null) Object.assign(this, { isFresh: false, sight: null })
        return this.listener.onChange()
      }
      case 'view': {
        const { number, game, view, from, left } = message
        const before = this.sight?.view.log ?? []
        // Something in between has got lost. Everything is sent again on a new line.
        if (from > before.length) return this.lose()
        const sight = { number, game, left, isFresh: this.isFresh, view: { ...view, log: [...before.slice(0, from), ...view.log] } }
        this.sight = sight
        this.isFresh = false
        return this.listener.onSight(sight)
      }
      case 'raised':
        return this.listener.onRaised?.(message.seat, message.places)
      case 'moves':
        return this.listener.onMoves?.(message.moves)
      case 'react':
        return this.listener.onReaction?.(message)
      case 'earned':
        return this.listener.onEarned?.(message.game, message.answer)
      case 'refused':
        if (message.why === 'move') return this.listener.onRefused(message.text)
        this.why = message.why
        this.game = message.game ?? this.game
        return this.end('refused')
      case 'ping':
        this.line!.send(JSON.stringify({ type: 'pong' } satisfies ToRoom))
    }
  }
  private look() {
    const silence = Date.now() - this.heardAt
    if (silence > DEAD) this.lose()
    else if (silence > SILENT) this.line!.send('ping')
  }
}
