import { computerPlayer, type Person } from './people'

/*
 * Which character a computer player has: its difficulty decides, so that everybody can see how well it thinks. The lists are
 * in `src/data/bot-characters.json`. See docs/bots/BOTS.md.
 */

/** The characters for each difficulty. */
export type Cast = Record<string, readonly number[]>
/** Somebody at the table. `level` is only there for computer players, as it was chosen: also "random". */
export interface Sitter {
  person: Person
  level?: string
  /** Somebody picked this character for a computer player, so whoever else has it makes way. */
  isChosen?: boolean
}
/** No character at all, so that anybody fits better. */
export const NOBODY = -1

/**
 * Gives every computer player a character that goes with its difficulty. Nobody is there twice as long as that can be helped.
 * Whoever fits stays: those whose character was picked first of all.
 */
export function castBots(all: readonly Sitter[], characters: Cast, luck: () => number): Person[] {
  const used = new Set(all.flatMap(({ person, level }) => (level === undefined ? [person.character] : [])))
  const thoseFor = (level: string) => characters[level] ?? characters.normal
  const stays = all.map(({ level }) => level === undefined)
  for (const picked of [true, false]) {
    for (const [i, { person: { character }, level, isChosen = false }] of all.entries()) {
      if (level === undefined || isChosen !== picked || !thoseFor(level).includes(character) || used.has(character)) continue
      used.add(character)
      stays[i] = true
    }
  }
  return all.map(({ person, level }, i) => {
    if (stays[i]) return person
    const those = thoseFor(level!)
    const free = those.filter((each) => !used.has(each))
    // Everybody is there already. Then there are two of them.
    if (free.length === 0 && those.includes(person.character)) return person
    const from = free.length > 0 ? free : those
    const character = from[Math.min(from.length - 1, Math.floor(luck() * from.length))]
    used.add(character)
    return { ...person, character }
  })
}

/** A computer player whose character somebody else at this table has too says its colour as well: "Red Fool". */
export const markDoubles = <Someone extends Person>(people: readonly Someone[]): Someone[] =>
  people.map((person, i) => {
    const isDouble = person.isBot === true && people.some(({ character }, j) => j !== i && character === person.character)
    if (isDouble === (person.isDouble === true)) return person
    const { isDouble: _, ...one } = person
    return (isDouble ? { ...one, isDouble } : one) as Someone
  })

/** A new computer player beside these. */
export const newBot = (others: readonly Sitter[], level: string, color: number, characters: Cast, luck: () => number): Person =>
  castBots([...others, { person: computerPlayer(NOBODY, color), level }], characters, luck).at(-1)!
