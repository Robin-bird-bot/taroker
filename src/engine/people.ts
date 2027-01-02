/*
 * Who sits at a table: a name, one of the 22 Tarot characters, and a colour. Shared by both games, the rooms and the
 * screens. The rules know nothing of it: they only know seats.
 */

export interface Person {
  /** What they typed. Empty: they are called after their character. */
  name: string
  /** The number of the Tarot card, 0 to 21. */
  character: number
  /** Which of the eight colours, by its place in `COLOR_NAMES`. */
  color: number
  /** They sit at the table in the colours of their card and not in their own colour. */
  inCardColors: boolean
  /** Colours of their own: the number of a scheme, or a colour for each of their five parts. Without it they look as their player colour does. */
  wears?: Wears
  /** One of the game's computer players, and not somebody the computer plays on for. Some of them wear a second colour. */
  isBot?: true
  /** The special colour of their name, such as `fiery`. It is never taken from what a device says, only from a profile that owns it. */
  special?: string
}
/** A place in the palette, or any colour there is, such as `#1d74ba`. One with the name of a special colour behind it moves: `#ff9024~fiery`. */
export type Worn = number | string
export type Wears = number | readonly Worn[]

export const CHARACTERS = 22
/** The colours of a character that can be changed. */
export const SLOTS = 5
export const SCHEMES = 18
/** The palette, and behind it the colours of the looks that everybody can have without choosing. */
export const PLACES = 180 + 9
export const COLOR_NAMES = ['Blue', 'Red', 'Yellow', 'Green', 'Purple', 'Gray', 'Teal', 'Pink'] as const
export const LONGEST_NAME = 12

/** Who you are until you choose: the Magician in red. */
export const NEWCOMER: Person = { name: '', character: 1, color: 1, inCardColors: false }
/** The colours of the computer players, in the order they sit after you: yellow, green and blue. */
export const COMPUTER_COLORS = [2, 3, 0]
/** A computer player is called after its Tarot. */
export const computerPlayer = (character: number, color: number): Person => ({ name: '', character, color, inCardColors: false, isBot: true })

/**
 * He comes to a tournament of Warot when somebody would have nobody to play. His character and his colour are one behind
 * all the others, so nobody can ever choose them or be given them.
 */
export const REAPER: Person = { name: 'The Reaper', character: CHARACTERS, color: COLOR_NAMES.length, inCardColors: false }
export const isReaper = ({ character }: Pick<Person, 'character'>) => character === REAPER.character
/** Whose little picture somebody has. The Reaper has Death's. */
export const signOf = (character: number) => (character === REAPER.character ? 13 : character)

/** Without "The", and short enough for a name. */
const CHARACTER_NAMES = [
  'Fool', 'Magician', 'Priestess', 'Empress', 'Emperor', 'Hierophant', 'Lovers', 'Chariot', 'Strength', 'Hermit', 'Wheel',
  'Justice', 'Hanged Man', 'Death', 'Temperance', 'Devil', 'Tower', 'Star', 'Moon', 'Sun', 'Judgement', 'World',
]
/** Any character that is not taken. `luck` is a number from 0 to 1. */
export function anyCharacter(luck: number, taken: readonly number[]): number {
  const free = CHARACTER_NAMES.map((_, character) => character).filter((character) => !taken.includes(character))
  return free[Math.min(free.length - 1, Math.floor(luck * free.length))]
}

/** Letters, numbers, spaces, ' and -. Twelve at most. Someone may still be typing, so a space at the end stays. */
export const typedName = (text: string) => [...text.normalize('NFC').replace(/[^\p{L}\p{N} '-]/gu, '').trimStart()].slice(0, LONGEST_NAME).join('')

/** What everyone else reads. */
export const nameOf = ({ name, character }: Pick<Person, 'name' | 'character'>): string =>
  typedName(name).trim() || CHARACTER_NAMES[character]

const isBelow = (value: unknown, limit: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < limit

/** "Sam's", and "Lovers'" without another s. */
export const ownerOf = (name: string): string => (name === 'Lovers' ? "Lovers'" : `${name}'s`)

const isColor = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}(~[a-z]{2,12})?$/.test(value)
const isWorn = (value: unknown): value is Wears =>
  isBelow(value, SCHEMES) || (Array.isArray(value) && value.length === SLOTS && value.every((each) => isBelow(each, PLACES) || isColor(each)))

/** Takes what a device saved or sent and leaves nothing in it that could not have been chosen. */
export function readPerson(from: unknown, otherwise: Person = NEWCOMER): Person {
  const { name, character, color, inCardColors, wears } = (from && typeof from === 'object' ? from : {}) as Partial<Record<keyof Person, unknown>>
  return {
    name: typeof name === 'string' ? typedName(name).trim() : otherwise.name,
    character: isBelow(character, CHARACTERS) ? character : otherwise.character,
    color: isBelow(color, COLOR_NAMES.length) ? color : otherwise.color,
    inCardColors: typeof inCardColors === 'boolean' ? inCardColors : otherwise.inCardColors,
    ...(isWorn(wears) && { wears }),
  }
}

/** The colour they want if nobody else has it, otherwise the next free one. */
export function freeColor(wanted: number, taken: number[]): number {
  for (let i = 0; i < COLOR_NAMES.length; i++) {
    const color = (wanted + i) % COLOR_NAMES.length
    if (!taken.includes(color)) return color
  }
  return wanted
}

/** Gives one of them another colour. Whoever has it already takes theirs in exchange. */
export const withColor = <Someone extends Person>(people: Someone[], index: number, color: number): Someone[] =>
  people.map((each, i) => (i === index ? { ...each, color } : each.color === color ? { ...each, color: people[index].color } : each))
