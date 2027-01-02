import { useSyncExternalStore } from 'react'
import { CHARACTER_LINES, type Game } from '../../data'
import type { Brain } from '../../engine/brains'
import { REACTIONS_APART, reactionTo, type Reaction } from '../../engine/reactions'
import { ONLINE } from '../../online/games'
import { personAt } from './people'

/*
 * What a computer player just said, until somebody has seen it. In a room the server decides, so that everybody sees the
 * same. Here this device does.
 */

/** Something that could not be shown for so long, because there was something else to see, is not worth saying any more. */
const LATEST = 9000

let said: { reaction: Reaction; at: number } | null = null
let lastAt = -Infinity
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())

export function hear(reaction: Reaction) {
  said = { reaction, at: performance.now() }
  tell()
}
/** It is being shown now, or not worth it any more. */
export function heard(): Reaction | null {
  const now = said
  said = null
  return now && performance.now() - now.at < LATEST ? now.reaction : null
}
const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener))
export const useSaid = () => useSyncExternalStore(subscribe, () => said, () => said)

/** After a move on this device. `brains`: by seat, null for people and for whoever does not talk. */
export function feel(game: Game, before: unknown, after: unknown, brains: (Brain | null | undefined)[]) {
  const now = performance.now()
  if (now - lastAt < REACTIONS_APART) return
  for (const [seat, brain] of brains.entries()) {
    if (!brain) continue
    const one = reactionTo(ONLINE[game].feels(before as never, after as never, seat), CHARACTER_LINES[personAt(seat).character], brain, Math.floor(Math.random() * 2 ** 31))
    if (!one) continue
    lastAt = now
    return hear(one)
  }
}
