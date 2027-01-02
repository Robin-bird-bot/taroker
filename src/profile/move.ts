import { CARDS, KINDS, startOf, type CardKey } from './cards'
import type { Tries } from './account'
import { copiesOf, type Profile } from './profile'

/*
 * "Use on another device". One device asks for a code, and whoever types it on another one joins the same profile. A code is
 * good for ten minutes and for one use. See docs/SHOP.md, "Moving to another device".
 */

/** No letters that look like another one. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
export const CODE_LENGTH = 8
export const CODE_TIME = 10 * 60_000
export const newCode = (values: Uint32Array) => Array.from({ length: CODE_LENGTH }, (_, i) => LETTERS[values[i] % LETTERS.length]).join('')
/** A code the way somebody types it: small letters and gaps are fine. Null if it cannot be one. */
export function readCode(typed: unknown): string | null {
  if (typeof typed !== 'string') return null
  const code = typed.toUpperCase().replace(/[\s-]/g, '')
  return code.length === CODE_LENGTH && [...code].every((letter) => LETTERS.includes(letter)) ? code : null
}

const MOST_WRONG = 5
const PAUSE = 60_000
export const mayTry = ({ until }: Tries, now: number) => now >= until
/** After five wrong ones in a row there is a pause of a minute. A right one begins anew. */
export function tried({ wrong }: Tries, isRight: boolean, now: number): Tries {
  if (isRight) return { wrong: 0, until: 0 }
  return wrong + 1 >= MOST_WRONG ? { wrong: 0, until: now + PAUSE } : { wrong: wrong + 1, until: 0 }
}

/** What a profile holds, in a few numbers: to say what the other device would lose, and what it gets. */
export interface Worth {
  tickets: number
  /** Cards beyond those from the beginning, decks of their own, special colours, and rounds in the stats. */
  cards: number
  decks: number
  colors: number
  rounds: number
}
export function worthOf(profile: Profile): Worth {
  const extra = (key: CardKey) => copiesOf(profile, key) - startOf(key)
  return {
    tickets: profile.tickets,
    cards: KINDS.reduce((sum, kind) => sum + CARDS[kind].reduce((more, key) => more + extra(key), 0), 0),
    decks: Object.values(profile.decks).reduce((sum, { decks }) => sum + decks.length, 0),
    colors: profile.colors.length,
    rounds: Object.values(profile.stats).reduce((sum, { people, bots }) => sum + people.rounds[0] + bots.rounds[0], 0),
  }
}
/** Whether a device has things of its own that it would lose. */
export const hasOwn = ({ cards, decks, colors, rounds }: Worth) => cards + decks + colors + rounds > 0
