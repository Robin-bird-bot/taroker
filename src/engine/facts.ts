import type { Seat } from './turns'

/*
 * What one player did in one round that is over, in numbers that can be added up. Each game counts its own, from its log and
 * from how things stood at the end of the round. Stats, bounties and the tasks for special colours are all worked out from
 * this, so that they are the same alone, at a table with others and after a lost connection.
 */
export interface Facts {
  /** Null: this was only an extra hand to settle a tie, and no round. */
  won: boolean | null
  /** What they used, by kind, each thing once: it did something in this round or lay in front of them. */
  used: Record<string, string[]>
  /** How often something happened, or how much of it there was. */
  did: Record<string, number>
  /** What else was true about the round. */
  was: string[]
  /** Warot: every card they put down. The place of its rank, whether it was their first, second, third or a later one (0 to 3), and the lane. */
  lanes?: [rank: number, nth: number, lane: number][]
  /** Taroker: their best hand, and a Tarot that lay on it. For the list of their highest rounds. */
  best?: { hand: string; tarot?: string }
}
/** `key`: no other round of this game has the same one. `against`: everybody else in it, by seat. */
export interface RoundFacts extends Facts {
  key: string
  against: Seat[]
}

/** Adds to one of the counts. Nothing is kept for what never happened. */
export function count(did: Facts['did'], name: string, more = 1) {
  if (more > 0) did[name] = (did[name] ?? 0) + more
}
export const once = <T,>(list: readonly T[]): T[] => [...new Set(list)]
