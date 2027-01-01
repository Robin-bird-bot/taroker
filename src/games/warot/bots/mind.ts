/*
 * How well a computer player thinks. Every level follows the same rules and sees the same things. They differ in how much
 * they remember, how many possibilities they think through, and how far.
 */

export interface Mind {
  /** In how many guesses of the hidden cards it tries a move. */
  care: number
  /** How likely it still knows a card it has seen after each turn of the other one. 1 never forgets. */
  recall: number
  /** How many of its best moves it looks at a second time, playing on for some turns. */
  closer: number
  /** For how many turns it plays on. */
  ahead: number
  /** How much that counts next to the first impression, from 0 to 1. */
  trust: number
}

export const MINDS: Record<string, Mind> = {
  easy: { care: 2, recall: 0.6, closer: 0, ahead: 0, trust: 0 },
  normal: { care: 6, recall: 0.85, closer: 0, ahead: 0, trust: 0 },
  hard: { care: 6, recall: 0.85, closer: 0, ahead: 0, trust: 0 },
}

export const mindOf = ({ brain }: { brain?: { level: string } }): Mind => MINDS[brain?.level ?? 'normal'] ?? MINDS.normal
/** Quick and simple, with so many guesses. For checking the rules, and for testing thousands of games. */
export const quickly = (care: number): Mind => ({ ...MINDS.normal, care, closer: 0 })
