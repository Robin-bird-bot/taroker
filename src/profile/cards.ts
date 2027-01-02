import { TAROTS, WAROT_SPELLS, WAROT_WAR_ITEMS, type Game } from '../data'
import rules from '../data/deck-rules.json'
import { RANKS, SUITS } from '../engine/cards'
import { RITUAL_IDS } from '../games/taroker/rituals'
import { THEMED_IDS } from '../games/taroker/themes'
import { PERK_IDS } from '../games/warot/state'

/*
 * Every card somebody can have copies of, by a name that is the same on every device: `tarot:sun`, `tarot:fiery-sun`,
 * `ritual:12`, `card:cups-A` and `card:joker` for Taroker, `wtarot:sun`, `perk:strong`, `spell:fireball` and `item:mirage` for
 * Warot. Playing cards belong to both games.
 */
export const KINDS = ['tarot', 'ritual', 'card', 'wtarot', 'perk', 'spell', 'item'] as const
export type Kind = (typeof KINDS)[number]
export type CardKey = `${Kind}:${string}`

/** Nobody can have more of a card than this. */
export const COPIES: number = rules.copies
const THEMED = new Set<string>(THEMED_IDS)
export const isThemed = (key: CardKey) => THEMED.has(idIn(key))
export const keyOf = (kind: Kind, id: string | number): CardKey => `${kind}:${id}`
export const kindIn = (key: string) => key.slice(0, key.indexOf(':')) as Kind
export const idIn = (key: string) => key.slice(key.indexOf(':') + 1)

const PLAYING = SUITS.flatMap((suit) => RANKS.map((rank) => `${suit}-${rank}`))
/** All there are, in the order they are shown. */
export const CARDS: Record<Kind, readonly CardKey[]> = {
  tarot: [...TAROTS.taroker.map(({ id }) => id), ...THEMED_IDS].map((id) => keyOf('tarot', id)),
  ritual: RITUAL_IDS.map((id) => keyOf('ritual', id)),
  card: [...PLAYING, 'joker'].map((id) => keyOf('card', id)),
  wtarot: TAROTS.warot.map(({ id }) => keyOf('wtarot', id)),
  perk: PERK_IDS.map((id) => keyOf('perk', id)),
  spell: WAROT_SPELLS.map(({ id }) => keyOf('spell', id)),
  item: WAROT_WAR_ITEMS.map(({ id }) => keyOf('item', id)),
}
const ALL = new Set<string>(KINDS.flatMap((kind) => CARDS[kind]))
export const isCard = (key: unknown): key is CardKey => typeof key === 'string' && ALL.has(key)
/** The parts of a deck in each game. */
export const PARTS: Record<Game, readonly Kind[]> = { taroker: ['tarot', 'ritual', 'card'], warot: ['wtarot', 'perk', 'spell', 'item', 'card'] }

/** What everybody begins with. It is never written down, so that a card the game gets later is there for everyone at once. */
export const startOf = (key: CardKey): number =>
  kindIn(key) === 'tarot' && isThemed(key) ? rules.start.burdenTarots : key === 'card:joker' ? rules.start.jokers : rules.start.eachNormalCard
