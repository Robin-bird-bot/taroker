import basic from './constellations.json'
import advanced from './constellations-advanced.json'

export type SkyTier = 'basic' | 'rising' | 'ascended' | 'planet' | 'anomaly'

/** The words and the looks of a Constellation. What it does is in `games/taroker/constellations/`. */
export interface SkyText {
  id: string
  tier: SkyTier
  /** "Orion Rising". A Planet has only its name. */
  name: string
  /** Its name without the word for its tier. */
  plain: string
  /** Ascended ones only: "Eternal Hunter". */
  title?: string
  short: string
  hue: number
  /** How colourful it is, in percent, when that is not the usual. */
  saturation?: number
  /** Which border it has on the table. See "Look" in docs/rules/CONSTELLATIONS.md. */
  border: number | 'plain'
  /** Whose stars, lines and figure it has. Planets and Anomalies have none. */
  figure: string | null
  /** Where the figure is on its card, and its stars and lines. */
  box: number[]
  stars: number[][]
  lines: number[][]
}

const NOWHERE = { figure: null, box: [0, 0, 137, 187], stars: [], lines: [] }
const TIER_WORDS: Partial<Record<string, string>> = { rising: 'Rising', ascended: 'Ascended' }
/** The rare file was typed without the dots. */
const NAMES = new Map(basic.map(({ id, name }) => [id, name]))

/** All of them: the 25 basic ones first. */
export const SKIES: SkyText[] = [
  ...basic.map(({ id, name, short, hue, box, stars, lines }) => ({ id, tier: 'basic' as const, name, plain: name, short, hue, border: 'plain' as const, figure: id, box, stars, lines })),
  ...advanced.map((each) => {
    const { id, tier, text, hue, border } = each
    const of = 'base' in each ? basic.find((other) => other.id === each.base) : undefined
    const plain = (of && NAMES.get(of.id)) ?? each.name
    const word = TIER_WORDS[tier]
    return {
      id,
      tier: tier as SkyTier,
      name: word ? `${plain} ${word}` : plain,
      plain,
      ...('title' in each && each.title && { title: each.title }),
      short: text,
      hue,
      ...('saturation' in each && each.saturation !== undefined && { saturation: each.saturation }),
      // Invasion has the broken line, number 4.
      border: (border ?? 4) as number | 'plain',
      ...(of ? { figure: of.id, box: of.box, stars: of.stars, lines: of.lines } : NOWHERE),
    }
  }),
]
