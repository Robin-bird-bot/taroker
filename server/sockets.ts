import { CLOSED_FOR_NOW, MOST_A_SECOND, type FromLobby, type FromRoom } from '../src/online/messages'
import type { FromLine } from '../src/profile/line'

/* What every object does with its connections. */

/** How many messages came from each connection in this second. */
export class Pace {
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

export function tell(socket: ServerSocket | undefined, message: FromRoom | FromLobby | FromLine) {
  try {
    socket?.send(JSON.stringify(message))
  } catch {
    // It has just gone. The room hears of that by itself.
  }
}
export function shut(socket: ServerSocket | undefined, code: number = CLOSED_FOR_NOW) {
  try {
    socket?.close(code)
  } catch {
    // Closed already.
  }
}
