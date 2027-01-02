import type { Seat } from '../../../engine/turns'
import { warot, type WarotAction } from '../rules'
import { other, type Pending, type WarotState } from '../state'
import { imaginer, type Guess } from './imagine'
import type { Memory } from './memory'
import { worthOf, type Known } from './position'
import type { WarotView } from '../view'

/*
 * Trying a move in the rules, in some guesses of how the hidden cards lie, and looking at the position that comes out. This is
 * how computer players judge everything in a round: an attack, a card, a perk, a spell. Nothing here knows any of them by name.
 */

/** Every answer there is to what the game asks, except for going back. */
function answersTo(state: WarotState, pending: Pending): WarotAction[] {
  const { seat } = 'seat' in pending ? pending : { seat: pending.seats[0] }
  switch (pending.type) {
    case 'look':
      return [{ type: 'seen', seat }]
    case 'tie':
      return [{ type: 'tie', seat, choice: 'stay' }, { type: 'tie', seat, choice: 'die' }]
    case 'shuffle':
      return [{ type: 'shuffle', seat, yes: false }]
    case 'choice':
      return [...(pending.canSkip ? [null] : []), ...pending.options].map((at) => ({ type: 'choose', seat, at }))
    case 'aim':
      return warot.viewFor(state, seat).actions.filter(({ type }) => type === 'aim')
  }
}

/** What both have seen in a fight, and what nobody can tell any more after cards changed places. */
function learnt(state: WarotState, known: Known): Known {
  const now = [[...known[0]], [...known[1]]]
  // What a Hunter or a Doomsayer shows.
  for (const [seat, { lanes }] of state.players.entries()) for (const held of lanes) for (const key of held?.marks?.sees ?? []) if (!now[seat].includes(key)) now[seat].push(key)
  for (const entry of state.log) {
    if (entry.type === 'shuffled') {
      const keys = state.players[entry.seat].lanes.map((held) => held?.key)
      now[other(entry.seat)] = now[other(entry.seat)].filter((key) => !keys.includes(key))
    }
    if (entry.type !== 'fight') continue
    for (const { seat, lane, unseen } of entry.sides) {
      const held = typeof lane === 'number' && !unseen && state.players[seat].lanes[lane]
      if (held && !now[other(seat)].includes(held.key)) now[other(seat)].push(held.key)
    }
  }
  return [now[0], now[1]]
}

/** How many questions deep it looks at more than one answer. Beyond that it takes the first that is allowed. */
const DEEP = 2
/** Goes on until nothing is asked any more. Whoever is asked gives the answer that is best for them. */
export function settled(state: WarotState, known: Known, depth = 0): Guess {
  let now = state
  while (now.pending) {
    const { pending } = now
    const answers = answersTo(now, pending)
    let next: Guess | null = null
    let best = -Infinity
    for (const answer of answers) {
      const result = warot.applyAction(now, answer)
      if (!result.ok) continue
      if (answers.length === 1 || depth >= DEEP) {
        next = { state: result.state, known }
        break
      }
      const after = settled(result.state, known, depth + 1)
      const value = worthOf(after.state, 'seat' in pending ? pending.seat : 0, after.known)
      if (value > best) [next, best] = [after, value]
    }
    if (!next) break
    if (answers.length > 1 && depth < DEEP) return next
    now = next.state
  }
  return { state: { ...now, log: [] }, known: learnt(now, known) }
}

/** What comes of an action. Null if it is not allowed after all. */
export function tried({ state, known }: Guess, action: WarotAction): Guess | null {
  const result = warot.applyAction(state, action)
  return result.ok ? settled(result.state, known) : null
}

/** Some guesses of what the other one has. */
export function guessesOf(view: WarotView, memory: Memory, count: number, reads?: number): Guess[] {
  const imagine = imaginer(view, memory, reads)
  return Array.from({ length: count }, (_, i) => imagine(memory.seed + 7919 * (i + 1)))
}

export interface Judged {
  action: WarotAction
  /** What the position after it is worth, from 0 to 1, on average. */
  worth: number
  /** Whether it takes the turn. */
  ends: boolean
  /** What comes of it in each guess, and what each of these is worth. */
  afters: Guess[]
  worths: number[]
}
export const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
/** Judges each of these in every guess. */
export function judge(guesses: Guess[], seat: Seat, actions: WarotAction[], look = (after: Guess) => worthOf(after.state, seat, after.known)): Judged[] {
  return actions.flatMap((action): Judged[] => {
    const ends: boolean[] = []
    const afters: Guess[] = []
    const worths = guesses.flatMap((guess) => {
      const after = tried(guess, action)
      if (!after) return []
      ends.push(after.state.phase !== 'playing' || after.state.turn !== seat)
      afters.push(after)
      return [look(after)]
    })
    return worths.length > 0 ? [{ action, worth: mean(worths), ends: ends.filter(Boolean).length * 2 > ends.length, afters, worths }] : []
  })
}
/** What the position is worth as it is. */
export const worthNow = (guesses: Guess[], seat: Seat) => mean(guesses.map(({ state, known }) => worthOf(state, seat, known)))
