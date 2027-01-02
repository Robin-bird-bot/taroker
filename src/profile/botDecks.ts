import type { Game } from '../data'
import decks from '../data/bot-decks.json'
import type { Brain } from '../engine/brains'
import type { Cards } from './brings'
import { keyOf, PARTS, type CardKey, type Kind } from './cards'
import { startDeck } from './decks'

/*
 * The decks computer players bring: one for each way to play and each difficulty, within the same rules as everybody's.
 * `npm run botdecks` puts them together, and they stay the same from then on. See docs/DECKS.md.
 */

/** For each part a list such as "sun*3 moon star*2". */
type Written = Partial<Record<Kind, string>>
const ALL = decks as Partial<Record<Game, Record<string, Written>>>

export const written = (game: Game, cards: Cards): Written =>
  Object.fromEntries(PARTS[game].map((kind) => [kind, (Object.entries(cards) as [CardKey, number][]).flatMap(([key, count]) => (key.startsWith(`${kind}:`) ? [`${key.slice(kind.length + 1)}${count > 1 ? `*${count}` : ''}`] : [])).join(' ')]))
const read = (list: Written): Cards =>
  Object.fromEntries((Object.entries(list) as [Kind, string][]).flatMap(([kind, words]) => words.split(' ').filter(Boolean).map((word) => {
    const [id, count = '1'] = word.split('*')
    return [keyOf(kind, id), Number(count)]
  })))

/** What this computer player brings. One nobody has made a deck for has the one that everybody begins with. */
export function botDeck(game: Game, { level, archetype }: Brain): Cards {
  const list = ALL[game]?.[`${level} ${archetype}`]
  return list ? read(list) : startDeck(game).cards
}
