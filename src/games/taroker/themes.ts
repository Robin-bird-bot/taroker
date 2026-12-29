import { THEMED_TEXTS } from '../../data'
import { shuffle, type Seed } from '../../engine/random'
import { ordinaryTarots, STANDARD, THEMED_IN_DECK, type GameSettings } from './settings'
import type { HeldTarot, TarotId } from './state'
import { TAROTS } from './tarots'

/** The five themes. Each has its own Tarots, and a Burden that they give to whoever plays them. */
export const THEMES = ['fiery', 'celestial', 'corrupted', 'plagued', 'hexed'] as const
export type Theme = (typeof THEMES)[number]

export const THEMED_TAROTS = {
  fiery: ['fiery-justice', 'fiery-emperor', 'fiery-devil', 'fiery-chariot', 'fiery-sun', 'fiery-lovers', 'fiery-wheel', 'fiery-fool'],
  celestial: [
    'celestial-justice', 'celestial-magician', 'celestial-hermit', 'celestial-moon', 'celestial-star', 'celestial-empress', 'celestial-judgement', 'celestial-fool',
  ],
  corrupted: [
    'corrupted-justice', 'corrupted-priestess', 'corrupted-hanged-man', 'corrupted-tower', 'corrupted-hierophant', 'corrupted-strength', 'corrupted-temperance', 'corrupted-fool',
  ],
  plagued: ['plagued-justice', 'plagued-hermit', 'plagued-priestess', 'plagued-world', 'plagued-devil', 'plagued-chariot', 'plagued-death', 'plagued-fool'],
  hexed: ['hexed-justice', 'hexed-moon', 'hexed-hierophant', 'hexed-magician', 'hexed-emperor', 'hexed-hanged-man', 'hexed-star', 'hexed-fool'],
} as const satisfies Record<Theme, readonly string[]>
export type ThemedId = (typeof THEMED_TAROTS)[Theme][number]
export const THEMED_IDS: ThemedId[] = THEMES.flatMap((theme) => [...THEMED_TAROTS[theme]])

const STACKS = new Map(THEMED_TEXTS.map(({ id, stacks }) => [id, stacks]))
/** How many stacks of its Burden a themed Tarot gives to whoever plays it. */
export const stacksOf = (id: TarotId): number => STACKS.get(id) ?? 0

/** The theme of a Tarot, or null for one of the ordinary 22. */
export const themeOf = (id: TarotId): Theme | null => THEMES.find((theme) => id.startsWith(`${theme}-`)) ?? null

/**
 * The themed cards for a deck, `most` of them. When the themes hold more than fit, each gives as many as the others, by chance. If
 * that does not come out even, chance also says which themes give one more.
 */
export function themedCards(themes: readonly Theme[], seed: Seed, most: number = THEMED_IN_DECK.normal): [ThemedId[], Seed] {
  const all = THEMES.filter((theme) => themes.includes(theme))
  if (all.length * THEMED_TAROTS.fiery.length <= most) return [all.flatMap((theme) => [...THEMED_TAROTS[theme]]), seed]
  let order: Theme[]
  ;[order, seed] = shuffle(all, seed)
  const piles = order.map((theme): ThemedId[] => {
    let pile: ThemedId[]
    ;[pile, seed] = shuffle<ThemedId>(THEMED_TAROTS[theme], seed)
    return pile
  })
  return [Array.from({ length: most }, (_, i) => piles[i % piles.length][Math.floor(i / piles.length)]), seed]
}

/** A player's whole Tarot deck, shuffled. */
export function tarotDeckFor(themes: readonly Theme[], seed: Seed, settings: GameSettings = STANDARD): [HeldTarot[], Seed] {
  const [themed, next] = themedCards(themes, seed, THEMED_IN_DECK[settings.burdens])
  // Those that do nothing yet stay out.
  return shuffle<HeldTarot>([...ordinaryTarots(settings), ...themed.filter((id) => id in TAROTS)], next)
}
