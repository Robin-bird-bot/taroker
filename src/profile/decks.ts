import { type Game } from '../data'
import rules from '../data/deck-rules.json'
import { CARDS, COPIES, idIn, isCard, isThemed, kindIn, PARTS, startOf, type CardKey, type Kind } from './cards'

/*
 * Decks that somebody has put together: what may be in one, and what is still missing. The rules are in docs/DECKS.md, and
 * every number is in src/data/deck-rules.json.
 */

export interface Deck {
  name: string
  cards: Partial<Record<CardKey, number>>
}
/** All decks somebody has for one of the games, and which of them they play with. */
export interface DeckBox {
  at: number
  decks: Deck[]
}
/** How many copies of a card somebody has. */
export type Has = (key: CardKey) => number

interface Limits {
  min: number
  max: number
}
const LIMITS: Record<Game, Partial<Record<Kind, Limits>>> = {
  taroker: { tarot: rules.taroker.tarots, ritual: rules.taroker.rituals, card: rules.taroker.playingCards },
  warot: { wtarot: rules.warot.tarots, perk: rules.warot.perks, spell: rules.warot.spells, item: rules.warot.warItems, card: rules.warot.playingCards },
}
export const limitsOf = (game: Game, kind: Kind): Limits => LIMITS[game][kind]!
export const MOST_STRENGTH = rules.warotStrength.max
export const REGULAR_EACH = rules.regularTarotsForEachBurdenTarot

/** What a playing card counts toward the strength of a Warot deck. */
export function worthOf(key: CardKey): number {
  const rank = idIn(key) === 'joker' ? 'Joker' : idIn(key).split('-')[1]
  return (rules.warotStrength as Record<string, unknown>)[rank] === undefined ? Number(rank) : ((rules.warotStrength as Record<string, unknown>)[rank] as number)
}

export const cardsIn = (deck: Deck, kind: Kind): [key: CardKey, copies: number][] => CARDS[kind].flatMap((key): [CardKey, number][] => (deck.cards[key] ? [[key, deck.cards[key]]] : []))
export const sizeOf = (deck: Deck, kind: Kind) => cardsIn(deck, kind).reduce((sum, [, copies]) => sum + copies, 0)
export const strengthOf = (deck: Deck) => cardsIn(deck, 'card').reduce((sum, [key, copies]) => sum + copies * worthOf(key), 0)
export const themedIn = (deck: Deck) => cardsIn(deck, 'tarot').reduce((sum, [key, copies]) => sum + (isThemed(key) ? copies : 0), 0)

/** Why a part of a deck cannot be played with as it is. */
export type Problem =
  | { why: 'few' | 'many'; count: number }
  /** More regular Tarots are needed beside the Burden Tarots. */
  | { why: 'regular'; count: number }
  | { why: 'strength'; count: number }
  /** There are more of a card in it than its owner has. */
  | { why: 'missing'; count: number; card: CardKey }

export function problemIn(game: Game, deck: Deck, kind: Kind, has: Has): Problem | null {
  const { min, max } = limitsOf(game, kind)
  const size = sizeOf(deck, kind)
  const missing = cardsIn(deck, kind).find(([key, copies]) => copies > Math.min(COPIES, has(key)))
  if (missing) return { why: 'missing', count: missing[1] - Math.min(COPIES, has(missing[0])), card: missing[0] }
  if (size < min) return { why: 'few', count: min - size }
  if (size > max) return { why: 'many', count: size - max }
  if (kind === 'tarot') {
    const themed = themedIn(deck)
    const short = themed * REGULAR_EACH - (size - themed)
    if (short > 0) return { why: 'regular', count: short }
  }
  if (kind === 'card' && game === 'warot' && strengthOf(deck) > MOST_STRENGTH) return { why: 'strength', count: strengthOf(deck) - MOST_STRENGTH }
  return null
}
/**
 * Why one more of a card cannot go into a deck. `shop`: they have none of it. `four`: nobody can have more. `owned`: every copy they
 * have is in it. `regular`: a Burden Tarot, and there are too few regular ones beside it.
 */
export type Refusal = 'shop' | 'four' | 'owned' | 'full' | 'regular' | 'strength'
export function whyNot(game: Game, deck: Deck, key: CardKey, has: Has): Refusal | null {
  const kind = kindIn(key)
  const own = Math.min(COPIES, has(key))
  if (own === 0) return 'shop'
  if ((deck.cards[key] ?? 0) >= own) return own >= COPIES ? 'four' : 'owned'
  const size = sizeOf(deck, kind)
  if (size >= limitsOf(game, kind).max) return 'full'
  const themed = themedIn(deck)
  if (kind === 'tarot' && isThemed(key) && (themed + 1) * REGULAR_EACH > size - themed) return 'regular'
  if (kind === 'card' && game === 'warot' && strengthOf(deck) + worthOf(key) > MOST_STRENGTH) return 'strength'
  return null
}
/** The deck with one more or one less of a card. */
export function withCard(deck: Deck, key: CardKey, by: 1 | -1): Deck {
  const { [key]: copies = 0, ...cards } = deck.cards
  return { ...deck, cards: copies + by > 0 ? { ...cards, [key]: copies + by } : cards }
}
/** The deck without anything in one of its parts. */
export const emptied = (deck: Deck, kind: Kind): Deck => ({ ...deck, cards: Object.fromEntries(Object.entries(deck.cards).filter(([key]) => kindIn(key) !== kind)) as Deck['cards'] })

export const isReady = (game: Game, deck: Deck, has: Has) => PARTS[game].every((kind) => problemIn(game, deck, kind, has) === null)

const fromList = (keys: readonly CardKey[], copies: (key: CardKey) => number = () => 1) => Object.fromEntries(keys.map((key) => [key, copies(key)])) as Deck['cards']

/** Thirty playing cards within the limit, one of each at most: spread over all suits, with the strongest taken out again. */
function thirtyCards(): CardKey[] {
  const all = CARDS.card
  const list = all.filter((key, i) => key === 'card:joker' || (i * 5 + Math.floor(i / 13) * 3) % 52 < 29).slice(0, limitsOf('warot', 'card').max)
  while (list.reduce((sum, key) => sum + worthOf(key), 0) > MOST_STRENGTH) {
    const strongest = list.reduce((most, key, i) => (worthOf(key) > worthOf(list[most]) ? i : most), 0)
    list[strongest] = all.filter((key) => !list.includes(key)).sort((a, b) => worthOf(a) - worthOf(b))[0]
  }
  return list
}
/** What everybody can play with from the beginning: one of everything they have, and in Warot thirty of the playing cards. */
export function startDeck(game: Game, name = 'First Deck'): Deck {
  const cards: Deck['cards'] = {}
  for (const kind of PARTS[game]) {
    const keys = kind === 'card' && game === 'warot' ? thirtyCards() : CARDS[kind].filter((key) => startOf(key) > 0)
    Object.assign(cards, fromList(keys, (key) => (game === 'taroker' && kind === 'card' ? startOf(key) : 1)))
  }
  return { name, cards }
}

/** Adds cards by chance until a part is ready, and never takes any out, unless they are too strong together. */
export function filled(game: Game, deck: Deck, kind: Kind, has: Has, chance: () => number): Deck {
  const cards = { ...deck.cards }
  const pick = <T,>(list: readonly T[]) => list[Math.floor(chance() * list.length)]
  const room = (key: CardKey) => (cards[key] ?? 0) < Math.min(COPIES, has(key))
  const change = (key: CardKey, by: number) => {
    cards[key] = (cards[key] ?? 0) + by
    if (!cards[key]) delete cards[key]
  }
  for (let tries = 0; tries < 900; tries++) {
    const now = { name: deck.name, cards }
    const problem = problemIn(game, now, kind, has)
    if (!problem) break
    if (problem.why === 'missing') {
      change(problem.card, -problem.count)
      continue
    }
    if (problem.why === 'many') {
      change(pick(cardsIn(now, kind))[0], -1)
      continue
    }
    if (problem.why === 'strength') {
      const strong = cardsIn(now, kind).map(([key]) => key).sort((a, b) => worthOf(b) - worthOf(a))
      const weaker = CARDS[kind].filter((key) => worthOf(key) < 8 && room(key))
      if (weaker.length === 0) break
      change(strong[Math.floor(chance() * Math.min(6, strong.length))], -1)
      change(pick(weaker), 1)
      continue
    }
    const fitting = CARDS[kind].filter((key) => room(key) && !isThemed(key))
    if (fitting.length === 0) break
    change(pick(fitting), 1)
  }
  return { name: deck.name, cards }
}

// ---------- From a device ----------

export const MOST_DECKS = 60
export const LONGEST_NAME = 24
function readDeck(game: Game, from: unknown): Deck[] {
  if (typeof from !== 'object' || from === null) return []
  const { name, cards } = from as Record<string, unknown>
  if (typeof cards !== 'object' || cards === null) return []
  const isFine = ([key, copies]: [string, unknown]) => isCard(key) && PARTS[game].includes(kindIn(key)) && Number.isInteger(copies) && (copies as number) > 0 && (copies as number) <= COPIES
  return [{ name: typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, LONGEST_NAME).trim() : '', cards: Object.fromEntries(Object.entries(cards).filter(isFine)) as Deck['cards'] }]
}
/** The decks a device wants to be kept. They need not be ready, but there is nothing in them that is no card. */
export function readDecks(game: Game, from: unknown): DeckBox | null {
  if (typeof from !== 'object' || from === null || !Array.isArray((from as DeckBox).decks)) return null
  const decks = (from as DeckBox).decks.slice(0, MOST_DECKS).flatMap((deck) => readDeck(game, deck))
  const { at } = from as DeckBox
  return decks.length > 0 ? { at: Number.isInteger(at) && at >= 0 && at < decks.length ? at : 0, decks } : null
}
