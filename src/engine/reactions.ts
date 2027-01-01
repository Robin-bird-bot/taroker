import type { Brain } from './brains'
import { random, randomBelow, type Seed } from './random'

/*
 * A small bubble beside a computer player, now and then: a picture and a few words. It is only ever about what everybody can
 * see. A Hard one may also act, and then it means nothing at all. Which words fit which archetype is in
 * `src/data/bot-reactions.json`.
 */

export const MOODS = ['lost', 'scared', 'kill', 'win', 'lose', 'big', 'think', 'shock', 'smug', 'seen'] as const
export type Mood = (typeof MOODS)[number]
export type Lines = Record<string, Partial<Record<Mood, readonly string[]>>>

/** Something has happened that somebody might say something about. */
export interface Feeling {
  /** Whose: their place in the round they play in. */
  at: number
  mood: Mood
  /** How likely, from 0 to 1. */
  odds: number
}
export interface Reaction {
  at: number
  mood: Mood
  text: string
}
/** Never two in less than this, in milliseconds. */
export const REACTIONS_APART = 7000
/** So often somebody who plays Hard acts at the start of a turn: frightened, or sure of victory, whatever there is in the hand. */
const ACTS = 0.05

/** What comes of a few feelings: usually nothing, and never more than one. Nobody is told how somebody plays. */
export function reactionTo(feelings: Feeling[], lines: Lines, { level, archetype }: Brain, luck: Seed): Reaction | null {
  let seed = luck
  const acted = level === 'hard' ? feelings.filter(({ mood }) => mood === 'think').flatMap(({ at }): Feeling[] => [{ at, mood: 'scared', odds: ACTS / 2 }, { at, mood: 'smug', odds: ACTS / 2 }]) : []
  for (const { at, mood, odds } of [...feelings, ...acted]) {
    let value: number
    ;[value, seed] = random(seed)
    if (value >= odds) continue
    const some = lines[archetype]?.[mood] ?? lines.tactical?.[mood] ?? []
    return { at, mood, text: some.length > 0 ? some[randomBelow(some.length, seed)[0]] : '' }
  }
  return null
}
