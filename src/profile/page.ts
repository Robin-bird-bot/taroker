import { GAMES, type Game } from '../data'
import type { Profile } from './profile'
import { FEW, rowsOf } from './reading'

/*
 * The profile page: what it shows of the stats, and what of that is shown to others. A part that somebody hides is not sent to
 * anybody at all. docs/PROFILES.md, "The profile page"
 */

export const PARTS = ['games', 'people', 'bots', 'used', 'best'] as const
export type Part = (typeof PARTS)[number]
export const isPart = (value: unknown): value is Part => PARTS.includes(value as Part)

/** A Tarot, Ritual or perk, and in how many rounds it was used or won. */
export interface Used {
  kind: string
  id: string
  used: number
  rate: number
}
export interface Page {
  /** Games played. */
  games?: number
  people?: [won: number, lost: number]
  bots?: [won: number, lost: number]
  used?: Used[]
  best?: Used[]
}
export type Pages = Record<Game, Page>

/** What counts as something that is used. */
const KINDS: Record<Game, readonly string[]> = { taroker: ['tarot', 'ritual'], warot: ['tarot', 'perk'] }
const MANY = 4

/** With `isForOthers` everything hidden is left out. */
export function pagesOf(profile: Pick<Profile, 'stats' | 'hidden'>, isForOthers: boolean): Pages {
  const pageOf = (game: Game): Page => {
    const stats = profile.stats[game]
    const row = ({ kind, id, used, rate }: Used): Used => ({ kind, id, used, rate })
    const page: Required<Page> = {
      games: stats.people.games[0] + stats.people.games[1] + stats.bots.games[0] + stats.bots.games[1],
      people: [...stats.people.games],
      bots: [...stats.bots.games],
      used: rowsOf(stats, KINDS[game], 'all', 'used').slice(0, MANY).map(row),
      // The same rule as in the stats: under so many uses a win rate says little.
      best: rowsOf(stats, KINDS[game], 'all', 'best').filter(({ used }) => used >= FEW).slice(0, MANY).map(row),
    }
    return Object.fromEntries(PARTS.filter((part) => !isForOthers || !profile.hidden.includes(part)).map((part) => [part, page[part]]))
  }
  return Object.fromEntries(GAMES.map((game) => [game, pageOf(game)])) as Pages
}
