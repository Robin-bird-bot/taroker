/*
 * How well a computer player thinks. Every level follows the same rules and sees the same things. They differ in how much
 * they remember, how many possibilities they think through, and how far.
 */

export interface Mind {
  /** In how many guesses of the hidden cards it tries a move. */
  care: number
  /** How likely it still knows a card it has seen after each turn of the other one. 1 never forgets. */
  recall: number
  /** What becomes of cards it knows when they change places: they are gone, it thinks it still knows where they are, or it knows that they are somewhere among them. */
  mixed: 'gone' | 'confused' | 'among'
  /** Whether it always lays its first cards in the same way, so that others can tell where the strong one is. */
  isCreature: boolean
  /** Whether it notices what the other one usually does. */
  notices: boolean
  /** How often it does not do the obvious: an Ace right after a face card was seen. Otherwise everybody would know what comes. */
  hides: number
  /** How many of its best moves it looks at a second time, playing on for some turns. */
  closer: number
  /** For how many turns it plays on. */
  ahead: number
  /** How much that counts next to the first impression, from 0 to 1. */
  trust: number
  /** How much better a move looks because it likes it, in parts of the chance to win the game. */
  bends: number
  /** How much its archetype decides about what it collects and bids on, from 0 to 1. */
  leans: number
  /** How well it knows what Tarots, perks, spells, War items and cards are really worth: only what anybody would guess, or what thousands of games have shown. */
  knows: number
  /** At an auction: what a gem kept for the next one is worth, next to its number, and how much it counts that others do not get something, next to getting it. */
  keeps: number
  denies: number
  /** How far off it can be about what something is worth, in parts of it. */
  taste: number
  /** How much it reads into how the other one plays: nothing, or everything that usually goes with it. */
  reads: number
  /** How often it takes its second or third best move, and how much worse that may be. */
  slips: number
  slack: number
}

export const MINDS: Record<string, Mind> = {
  easy: { care: 2, recall: 0.6, mixed: 'gone', isCreature: true, notices: false, hides: 0, closer: 0, ahead: 0, trust: 0, bends: 0.03, leans: 1, knows: 0.1, keeps: 0.35, denies: 0, taste: 0.5, reads: 0, slips: 0.35, slack: 0.03 },
  normal: { care: 4, recall: 0.85, mixed: 'confused', isCreature: false, notices: false, hides: 0, closer: 2, ahead: 0, trust: 0.5, bends: 0.02, leans: 1, knows: 0.35, keeps: 0.75, denies: 0, taste: 0.3, reads: 0, slips: 0.15, slack: 0.015 },
  hard: { care: 10, recall: 1, mixed: 'among', isCreature: false, notices: true, hides: 0.35, closer: 4, ahead: 0, trust: 0.5, bends: 0.012, leans: 1, knows: 1, keeps: 0.75, denies: 0, taste: 0.05, reads: 1, slips: 0, slack: 0 },
}

export const mindOf = ({ brain }: { brain?: { level: string } }): Mind => MINDS[brain?.level ?? 'normal'] ?? MINDS.normal
/** Plays like the best, but looks less far, so that many thousands of games can be measured. */
export const measuring = (care: number): Mind => ({ ...MINDS.hard, care, closer: 0 })
/** Quick and simple, with so many guesses. For checking the rules, and for testing thousands of games. */
export const quickly = (care: number): Mind => ({ ...MINDS.normal, care, closer: 0 })
