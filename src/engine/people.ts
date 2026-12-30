/*
 * Who sits at a table: a name, one of the 22 Tarot characters, and a colour. Shared by both games, the rooms and the
 * screens. The rules know nothing of it: they only know seats.
 */

export interface Person {
  /** What they typed. Empty: they are called after their character. */
  name: string
  /** The number of the Tarot card, 0 to 21. */
  character: number
  /** Which of the six colours, 0 to 5: blue, red, yellow, green, purple, gray. */
  color: number
  /** They sit at the table in the colours of their card and not in their own colour. */
  inCardColors: boolean
}

export const CHARACTERS = 22
export const COLOR_NAMES = ['Blue', 'Red', 'Yellow', 'Green', 'Purple', 'Gray'] as const
export const LONGEST_NAME = 12

/** The computer players, in the order they sit after you, and who you are until you choose. */
export const COMPUTERS: readonly Person[] = [
  { name: 'Ash', character: 1, color: 1, inCardColors: false },
  { name: 'Vesper', character: 2, color: 3, inCardColors: false },
  { name: 'Rook', character: 15, color: 0, inCardColors: false },
]
export const NEWCOMER: Person = { name: '', character: 16, color: 2, inCardColors: false }

const CHARACTER_NAMES = [
  'Fool', 'Magician', 'High Priestess', 'Empress', 'Emperor', 'Hierophant', 'Lovers', 'Chariot', 'Strength', 'Hermit', 'Wheel',
  'Justice', 'Hanged Man', 'Death', 'Temperance', 'Devil', 'Tower', 'Star', 'Moon', 'Sun', 'Judgement', 'World',
]

/** Letters, numbers, spaces, ' and -. Twelve at most. Someone may still be typing, so a space at the end stays. */
export const typedName = (text: string) => [...text.normalize('NFC').replace(/[^\p{L}\p{N} '-]/gu, '').trimStart()].slice(0, LONGEST_NAME).join('')

/** What everyone else reads. */
export const nameOf = ({ name, character }: Pick<Person, 'name' | 'character'>): string =>
  (typedName(name).trim() || CHARACTER_NAMES[character]).slice(0, 14)

const isBelow = (value: unknown, limit: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < limit

/** Takes what a device saved or sent and leaves nothing in it that could not have been chosen. */
export function readPerson(from: unknown, otherwise: Person = NEWCOMER): Person {
  const { name, character, color, inCardColors } = (from && typeof from === 'object' ? from : {}) as Partial<Record<keyof Person, unknown>>
  return {
    name: typeof name === 'string' ? typedName(name).trim() : otherwise.name,
    character: isBelow(character, CHARACTERS) ? character : otherwise.character,
    color: isBelow(color, COLOR_NAMES.length) ? color : otherwise.color,
    inCardColors: typeof inCardColors === 'boolean' ? inCardColors : otherwise.inCardColors,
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
