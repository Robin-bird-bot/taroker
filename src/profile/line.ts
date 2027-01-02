import type { Game } from '../data'
import type { Base } from '../online/base'
import { isRoomId } from '../online/messages'
import { faceOf, friendsOf, rowsOf, type Doing, type Friend, type FriendList, type Shown, type Somebody, type Stand } from './friends'

/*
 * Who is online. Every open app has one line to its own profile, which sleeps nearly all the time. When somebody comes or goes,
 * their profile tells those of their friends once. What somebody is doing is only passed on to friends who are looking at their
 * list at that moment. Nobody ever asks again and again. docs/PROFILES.md, "Friends"
 */

/** Gone for less than this does not count. */
export const A_MINUTE = 60_000
/** An open app gives a sign of life every 45 seconds. Without one for so long it is gone, whatever its line says. */
export const SILENT = 150_000
/** So many friends can look at the same time. */
const MOST_LOOKERS = 12
/** So many windows and devices of one profile. */
export const MOST_LINES = 12
/** An alarm at Cloudflare can ring a little early. */
const EARLY = 100

/** From an app. */
export type ToLine =
  /** The first thing it says. */
  | { type: 'hello'; doing: Doing }
  | { type: 'doing'; doing: Doing }
  /** Its list of friends is on the screen, or no longer. */
  | { type: 'look'; isLooking: boolean }
/** To an app. */
export type FromLine =
  | { type: 'friends'; list: FriendList }
  /** One of them has come, gone, or does something else. */
  | { type: 'friend'; how: 'come' | 'gone' | 'else'; friend: Somebody & Stand }
  | { type: 'invite'; from: Somebody; game: Game; room: string }

/** What a line carries with it, also while everything else is forgotten. */
export interface Tag {
  id: string
  username: string
  /** Which device, by what comes out of its key. */
  device: string
  /** Null until it has said hello. */
  doing: Doing | null
  isLooking: boolean
  /** When it came, or last said something. */
  at: number
  /** The friends who have this profile on their screen. */
  lookers: string[]
}
export interface Socket {
  tag: Tag
  keep(tag: Tag): void
  say(message: FromLine): void
  /** The last sign of life. */
  heardAt(): number
  close(code: number): void
}
/** Kept for when nobody is there. */
export interface Presence {
  id: string
  username: string
  /** Their friends believe that they are there. */
  isOnline: boolean
  /** When the last of their apps was closed. */
  goneAt: number | null
}
/** The line of another profile. */
export interface Neighbor {
  /** `to`: the number of this profile, which does not know it while nobody is there. */
  greeted(by: Somebody & Stand, to: string): Promise<Stand>
  left(by: Somebody & Stand): Promise<void>
  looked(by: string | null): Promise<Stand>
  /** False if nobody is looking any more. */
  told(about: Somebody & Stand): Promise<boolean>
}
export interface Wires {
  db: Base
  sockets(): Socket[]
  other(id: string): Neighbor
  load(): Promise<Presence | undefined>
  save(presence: Presence): void
  wakeAt(time: number): void
  /** A friend has come, and nobody of this profile has the game open. */
  missed?(to: string, username: string): void
  now(): number
}

/** Signed out by a new passcode, or one window too many. It does not come back by itself. */
export const SIGNED_OUT = 4003

const isGame = (game: unknown): game is Game => game === 'taroker' || game === 'warot'
function readDoing(value: unknown): Doing {
  const { at, game, room } = (value ?? {}) as Record<string, unknown>
  if (at === 'alone' && isGame(game)) return { at, game }
  if ((at === 'table' || at === 'playing' || at === 'watching') && isGame(game) && typeof room === 'string' && isRoomId(room)) return { at, game, room }
  return { at: 'menu' }
}
const shown = (doing: Doing): Shown => (doing.at === 'menu' ? { at: 'menu' } : { at: doing.at, game: doing.game })
const isSame = (one: unknown, two: unknown) => JSON.stringify(one) === JSON.stringify(two)

export class Lines {
  constructor(private readonly wires: Wires) {}

  /** Those that are really there. */
  private alive(): Socket[] {
    const { sockets, now } = this.wires
    return sockets().filter((each) => each.tag.doing && now() - each.heardAt() < SILENT)
  }
  /** What they did last counts, if several are open. Somebody at a table is at a table, whatever their other window shows. */
  private doing(all: Socket[]): Doing | null {
    const weight = ({ at }: Doing) => (at === 'menu' ? 0 : 1)
    return [...all].sort((a, b) => weight(b.tag.doing!) - weight(a.tag.doing!) || b.tag.at - a.tag.at)[0]?.tag.doing ?? null
  }
  private async stand(): Promise<Stand> {
    const all = this.alive()
    const doing = this.doing(all)
    if (doing) return { isOnline: true, doing: shown(doing), seen: null }
    const presence = await this.wires.load()
    if (!presence) return { isOnline: false, doing: null, seen: null }
    let { goneAt } = presence
    if (presence.isOnline && goneAt === null) {
      goneAt = this.lostAt()
      this.leaves({ ...presence, goneAt })
      for (const each of this.wires.sockets()) each.close(1001)
    }
    // Away for a moment. Nobody has to know.
    if (presence.isOnline && this.wires.now() - goneAt! < A_MINUTE) return { isOnline: true, doing: { at: 'menu' }, seen: null }
    return { isOnline: false, doing: null, seen: goneAt }
  }
  /**
   * Nobody is there, and nobody has said goodbye. A phone that went to sleep was last heard of some time ago. Without any line
   * at all there is a new version of the server, which cuts every line, and they are all back in a moment.
   */
  private lostAt(): number {
    const lost = this.wires.sockets().filter(({ tag }) => tag.doing)
    return lost.length > 0 ? Math.max(...lost.map((each) => each.heardAt())) : this.wires.now()
  }
  private leaves(presence: Presence) {
    this.wires.save(presence)
    this.wires.wakeAt(Math.max(presence.goneAt! + A_MINUTE, this.wires.now() + 1000))
  }

  private async myself(id: string): Promise<Somebody> {
    const row = await this.wires.db.prepare('SELECT username, face FROM people WHERE profile = ?1').bind(id).first<{ username: string; face: string | null }>()
    return { username: row?.username ?? '', face: faceOf(row?.face ?? null) }
  }
  /** Everybody, and how they stand. `ask` is how each of them is asked. */
  private async listFor(id: string, ask: (one: Neighbor, id: string) => Promise<Stand>): Promise<FriendList> {
    const { db, other, now } = this.wires
    const { friends, ...rest } = await rowsOf(db, id, now())
    const all = await Promise.all(
      friends.map(async (row): Promise<Friend> => {
        // One that cannot be asked right now is shown as if they were not there.
        const stand = await ask(other(row.other), row.other).catch((): Stand => ({ isOnline: false, doing: null, seen: null }))
        return { username: row.username, face: faceOf(row.face), bell: row.bell === 1, ...stand }
      }),
    )
    return { friends: all, ...rest }
  }

  // ---------- From the apps of this profile ----------

  async message(socket: Socket, data: unknown) {
    const { type, doing, isLooking } = (data ?? {}) as Record<string, unknown>
    const now = this.wires.now()
    if (type === 'hello' && !socket.tag.doing) return this.hello(socket, readDoing(doing))
    if (!socket.tag.doing) return
    if (type === 'doing') {
      const before = this.doing(this.alive())
      socket.keep({ ...socket.tag, doing: readDoing(doing), at: now })
      const after = this.doing(this.alive())
      if (after && !isSame(before && shown(before), shown(after))) await this.tellLookers()
    } else if (type === 'look') {
      const { id } = socket.tag
      socket.keep({ ...socket.tag, isLooking: isLooking === true })
      if (isLooking === true) socket.say({ type: 'friends', list: await this.listFor(id, (one) => one.looked(id)) })
    }
  }
  private async hello(socket: Socket, doing: Doing) {
    const { load, save, now } = this.wires
    const { id, username } = socket.tag
    const others = this.alive()
    const presence = await load()
    const goneAt = presence?.goneAt ?? this.lostAt()
    const wasHere = others.length > 0 || (presence?.isOnline === true && now() - goneAt < A_MINUTE)
    // One that broke without a word is no window any more.
    for (const each of this.wires.sockets()) if (each.tag.doing && now() - each.heardAt() >= SILENT) each.close(1001)
    socket.keep({ ...socket.tag, doing, at: now() })
    if (!wasHere || presence?.goneAt !== null) save({ id, username, isOnline: true, goneAt: null })
    const me: Somebody & Stand = { ...(await this.myself(id)), isOnline: true, doing: shown(doing), seen: null }
    socket.say({ type: 'friends', list: await this.listFor(id, (one, to) => (wasHere ? one.looked(null) : one.greeted(me, to))) })
  }
  /** An app was closed, or lost its line. */
  async closed({ tag }: Socket) {
    if (!tag.doing) return
    const { now } = this.wires
    const [first] = this.alive()
    if (first) {
      // Whoever was told by this one is told by another one from now on.
      if (tag.lookers.length > 0) first.keep({ ...first.tag, lookers: [...new Set([...first.tag.lookers, ...tag.lookers])].slice(0, MOST_LOOKERS) })
      return isSame(shown(tag.doing), shown(this.doing(this.alive())!)) ? undefined : this.tellLookers()
    }
    const presence = await this.wires.load()
    if (presence?.isOnline && presence.goneAt === null) this.leaves({ ...presence, goneAt: now() })
  }
  /** Somebody has been gone for a minute. */
  async alarm() {
    const { db, load, save, wakeAt, other, now } = this.wires
    const presence = await load()
    if (!presence?.isOnline || presence.goneAt === null || this.alive().length > 0) return
    if (now() < presence.goneAt + A_MINUTE - EARLY) return wakeAt(presence.goneAt + A_MINUTE)
    save({ ...presence, isOnline: false })
    const me: Somebody & Stand = { ...(await this.myself(presence.id)), isOnline: false, doing: null, seen: presence.goneAt }
    await Promise.all((await friendsOf(db, presence.id)).map((each) => other(each).left(me).catch(() => {})))
  }
  private async tellLookers() {
    const holder = this.wires.sockets().find(({ tag }) => tag.lookers.length > 0)
    if (!holder) return
    const me: Somebody & Stand = { ...(await this.myself(holder.tag.id)), ...(await this.stand()) }
    const still = await Promise.all(holder.tag.lookers.map((each) => this.wires.other(each).told(me).catch(() => false)))
    holder.keep({ ...holder.tag, lookers: holder.tag.lookers.filter((_, i) => still[i]) })
  }
  /** Another passcode: only the device where it was chosen stays. */
  signedOut(device: string) {
    for (const each of this.wires.sockets()) if (each.tag.device !== device) each.close(SIGNED_OUT)
  }

  // ---------- From other profiles ----------

  private sayAll = (message: FromLine, to = this.alive()) => to.forEach((each) => each.say(message))

  async greeted(by: Somebody & Stand, to: string): Promise<Stand> {
    if (this.alive().length === 0) this.wires.missed?.(to, by.username)
    this.sayAll({ type: 'friend', how: 'come', friend: by })
    return this.stand()
  }
  async left(by: Somebody & Stand) {
    this.sayAll({ type: 'friend', how: 'gone', friend: by })
  }
  async looked(by: string | null): Promise<Stand> {
    const [first] = this.alive()
    if (by && first && !first.tag.lookers.includes(by)) first.keep({ ...first.tag, lookers: [by, ...first.tag.lookers].slice(0, MOST_LOOKERS) })
    return this.stand()
  }
  async told(about: Somebody & Stand): Promise<boolean> {
    const looking = this.alive().filter(({ tag }) => tag.isLooking)
    this.sayAll({ type: 'friend', how: 'else', friend: about }, looking)
    return looking.length > 0
  }
  /** Somebody has asked, accepted, or is no friend any more. */
  async refreshed() {
    const [first] = this.alive()
    if (!first) return
    const { id } = first.tag
    const isLooking = this.alive().some(({ tag }) => tag.isLooking)
    this.sayAll({ type: 'friends', list: await this.listFor(id, (one) => one.looked(isLooking ? id : null)) })
  }
  async invited(from: Somebody, game: Game, room: string): Promise<boolean> {
    const all = this.alive()
    this.sayAll({ type: 'invite', from, game, room }, all)
    return all.length > 0
  }
  async roomNow(): Promise<string | null> {
    const doing = this.doing(this.alive())
    return doing && 'room' in doing ? doing.room : null
  }
}
