import { useSyncExternalStore } from 'react'
import type { Game } from '../../data'
import type { Somebody } from '../../profile/friends'

/* The small ribbon at the top of the screen: a friend has come online, or invites you. One at a time. */

export type Ribbon = { from: Somebody; at: number } & ({ kind: 'online' } | { kind: 'invite'; game: Game; room: string })
type New = { from: Somebody } & ({ kind: 'online' } | { kind: 'invite'; game: Game; room: string })
/** What waited so long that it is old news is left out. */
const OLD = { online: 20_000, invite: 120_000 }

let queue: Ribbon[] = []
const listeners = new Set<() => void>()
const change = (next: Ribbon[]) => {
  queue = next
  listeners.forEach((listener) => listener())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useRibbon = () => useSyncExternalStore(subscribe, () => queue[0] ?? null, () => null)
export function showRibbon(ribbon: New) {
  const isSame = (each: Ribbon) => each.kind === ribbon.kind && each.from.username === ribbon.from.username
  // Somebody who invites twice is not shown twice. The newer table counts.
  const [shown, ...waiting] = queue
  const next = { ...ribbon, at: Date.now() }
  if (shown && isSame(shown) && JSON.stringify({ ...shown, at: 0 }) === JSON.stringify({ ...next, at: 0 })) return
  change([...(shown ? [shown] : []), ...waiting.filter((each) => !isSame(each)), next])
}
/** The one on the screen is gone. */
export const nextRibbon = (now = Date.now()) => change(queue.slice(1).filter(({ kind, at }) => now - at < OLD[kind]))

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}
/** So much worse is it to lie on a card than on a button. */
const CARD = 1000
/** How far from the left a ribbon goes, so that it lies on no card: as near to the middle as it can. */
export function freeSpot(ribbon: { width: number; top: number; height: number }, room: number, cards: readonly Box[], others: readonly Box[] = []): number {
  const most = Math.max(0, room - ribbon.width)
  const covers = (left: number, { left: from, right, top, bottom }: Box) =>
    Math.max(0, Math.min(left + ribbon.width, right) - Math.max(left, from)) * Math.max(0, Math.min(ribbon.top + ribbon.height, bottom) - Math.max(ribbon.top, top))
  let best = most / 2
  let least = Infinity
  for (let off = 0; off <= most / 2 + 8; off += 8)
    for (const side of off ? [1, -1] : [1]) {
      const left = Math.min(most, Math.max(0, most / 2 + side * off))
      const cost = cards.reduce((sum, each) => sum + covers(left, each) * CARD, 0) + others.reduce((sum, each) => sum + covers(left, each), 0)
      if (cost >= least) continue
      least = cost
      best = left
    }
  return best
}
