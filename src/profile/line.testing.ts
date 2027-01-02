import { Lines, type FromLine, type Presence, type Socket, type Tag, type ToLine } from './line'
import type { Base } from '../online/base'

/** Everybody's line with the same rules as at Cloudflare, kept only as long as a test runs. The alarm has to be rung by hand. */
export function newStreet(db: Base, now: () => number, missed?: (to: string, username: string) => void) {
  const houses = new Map<string, ReturnType<typeof newHouse>>()
  /** How often one profile has spoken to another. At Cloudflare each time counts as a request. */
  const calls = { count: 0 }
  function newHouse() {
    const sockets: (Socket & { heard: FromLine[]; isOpen: boolean; spokeAt: number; closedWith: number | null })[] = []
    const kept: { presence?: Presence; alarm: number | null; writes: number } = { alarm: null, writes: 0 }
    const open = () => sockets.filter(({ isOpen }) => isOpen)
    const lines = new Lines({
      db,
      sockets: open,
      other: (id) => {
        calls.count++
        return at(id).lines
      },
      load: async () => structuredClone(kept.presence),
      save: (presence) => void ((kept.presence = structuredClone(presence)), kept.writes++),
      wakeAt: (time) => void ((kept.alarm = time), kept.writes++),
      now,
      missed,
    })
    return { lines, kept, open, sockets }
  }
  const at = (id: string) => {
    if (!houses.has(id)) houses.set(id, newHouse())
    return houses.get(id)!
  }
  /** An app is opened. */
  function connect(id: string, username: string, device = 'device') {
    const house = at(id)
    const socket = {
      tag: { id, username, device, doing: null, isLooking: false, at: now(), lookers: [] } as Tag,
      heard: [] as FromLine[], isOpen: true, spokeAt: now(), closedWith: null as number | null,
      // As at Cloudflare, where it has to fit into 2,048 bytes.
      keep(tag: Tag) {
        if (JSON.stringify(tag).length > 1500) throw new Error('Too much for a tag')
        this.tag = structuredClone(tag)
      },
      say(message: FromLine) { if (this.isOpen) this.heard.push(structuredClone(message)) },
      heardAt() { return this.spokeAt },
      close(code: number) { this.isOpen = false; this.closedWith = code },
    }
    house.sockets.push(socket)
    return {
      socket,
      get list() {
        const last = socket.heard.findLast((each) => each.type === 'friends')
        return last?.type === 'friends' ? last.list : null
      },
      heard: (type: FromLine['type']) => socket.heard.filter((each) => each.type === type),
      say: async (message: ToLine) => { socket.spokeAt = now(); await house.lines.message(socket, structuredClone(message)) },
      ping: () => void (socket.spokeAt = now()),
      async leave() { socket.isOpen = false; await house.lines.closed(socket) },
    }
  }
  /** Time has gone on: every alarm that is due rings, as at Cloudflare a little early. */
  async function ring() {
    for (const { kept, lines } of houses.values()) {
      if (kept.alarm === null || kept.alarm > now() + 2) continue
      kept.alarm = null
      await lines.alarm()
    }
  }
  return { at, connect, ring, calls }
}
