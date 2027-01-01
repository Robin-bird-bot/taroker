import { everyPlayingCard } from '../../../engine/cards'
import { isOpen } from '../cards'
import { kindOf, situationOf } from '../bots/reading'
import { playTwo, type Character } from './play'

/** How often each kind of card lay in each situation, and how often it would have by chance. */
export type Counts = Record<string, Record<string, [seen: number, expected: number]>>

/** Counts everything that lies face down and that the other one does not know, once for every turn. */
export function countReadings(seed: number, all: Character[], isPlain: boolean, counts: Counts) {
  playTwo(seed, all, isPlain, (state, memories) => {
    if (state.phase !== 'playing' || state.pending) return
    const seat = state.turn
    const them = state.players[1 - seat]
    const memory = memories[seat]
    const isKnown = (lane: number) => isOpen(them.lanes[lane]!) || memory.known[lane] !== undefined
    const hidden = them.lanes.flatMap((held, lane) => (held && !isKnown(lane) ? [{ held, lane }] : []))
    const unseen = [...hidden.map(({ held }) => held.card), ...them.hand.map(({ card }) => card), ...them.deck.map(({ card }) => card)]
    if (unseen.length === 0) return
    const note = (situation: string, kind: string) => {
      const row = (counts[situation] ??= {})
      for (const card of unseen) (row[kindOf(card)] ??= [0, 0])[1] += 1 / unseen.length
      row[kind][0]++
    }
    for (const { held, lane } of hidden) note(situationOf(memory.placed?.[lane], lane === them.tower), kindOf(held.card))
    for (const { card } of them.hand) note('hand', kindOf(card))
  })
}
export const KINDS = [...new Set(everyPlayingCard().map(kindOf))]
