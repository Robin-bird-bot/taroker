import { type Game } from '../data'
import shop from '../data/shop.json'
import { RANKS, SUITS } from '../engine/cards'
import { CARDS, COPIES, idIn, isThemed, kindIn, type CardKey, type Kind } from './cards'
import { ofDay } from './days'
import type { Has } from './decks'

/* Packs, and what is in one. Every price and every number is in src/data/shop.json. What they are about: docs/SHOP.md. */

export interface Pack {
  id: string
  games: Game[]
  name: string
  keep: number
  /** How many of them are shown to pick from. */
  draw?: number
  price: number
  color: string | null
  wrapper: string
  text: string
  /** Not on the shelf with the others, but on the Daily page. */
  soldOn?: 'daily'
}
export const PACKS = shop.packs as Pack[]
export const packOf = (id: string): Pack | undefined => PACKS.find((pack) => pack.id === id)
export const shelfOf = (game: Game): Pack[] => shop.shelf[game].map((id) => packOf(id)!)

/** Whose turn it is among the Burdens. They go round by date. */
export const burdenOf = (day: number): string => shop.burdenOrder[((day % shop.burdenOrder.length) + shop.burdenOrder.length) % shop.burdenOrder.length]

/** The pack of the day, and how many of it somebody can buy on one day. */
export const DAY_PACK: { pack: string; perDay: number } = shop.dayPack

const { tarot, burdenTarot, ritual, perk, spell, warItem, playingCard } = shop.single
const PRICES: Record<Kind, number> = { tarot, ritual, card: playingCard, wtarot: tarot, perk, spell, item: warItem }
/** A single card on the Daily page. */
export interface Single {
  card: CardKey
  price: number
}
/** The four cards of the day in a game. Everybody finds the same ones, because they come from the date. */
export function singlesOf(game: Game, day: number): Single[] {
  const regular = CARDS.tarot.filter((key) => !isThemed(key))
  const themed = CARDS.tarot.filter(isThemed)
  const lists = game === 'taroker' ? [regular, CARDS.ritual, themed, CARDS.card.filter((key) => key !== 'card:joker')] : [CARDS.wtarot, CARDS.perk, CARDS.spell, CARDS.item]
  return lists.map((list, i) => {
    const card = ofDay(list, day, (game === 'taroker' ? 20 : 30) + i)
    return { card, price: isThemed(card) ? burdenTarot : PRICES[kindIn(card)] }
  })
}

/** A card out of a pack. A golden one is a normal copy, and its picture in gold comes with it. */
export interface Drawn {
  card: CardKey
  golden?: true
}
export type Chance = () => number

const isFromDay = (day: number) => {
  const theme = burdenOf(day)
  return (key: CardKey) => isThemed(key) && idIn(key).startsWith(`${theme}-`)
}
const rankOf = (key: CardKey) => idIn(key).split('-')[1]
const suitOf = (key: CardKey) => idIn(key).split('-')[0]
const PLAYING = CARDS.card.filter((key) => key !== 'card:joker')
const isHigh = (key: CardKey) => ['J', 'Q', 'K', 'A'].includes(rankOf(key))
const CHEST: readonly Kind[] = ['wtarot', 'perk', 'spell', 'item']
const KIND_IN: Record<string, Kind> = { ritual: 'ritual', ritual2: 'ritual', wtarot: 'wtarot', wtarot2: 'wtarot', perk: 'perk', perk2: 'perk', spell: 'spell', spell2: 'spell', item: 'item', item2: 'item' }

/** The group that luck picks first. Only one with room for so many, and if there is none, the one with the most. */
function oneGroup(groups: readonly (readonly CardKey[])[], need: number, room: (keys: readonly CardKey[]) => number, chance: Chance): readonly CardKey[] {
  const fitting = groups.filter((keys) => room(keys) >= need)
  return fitting.length > 0 ? fitting[Math.floor(chance() * fitting.length)] : groups.toSorted((a, b) => room(b) - room(a))[0]
}

/** Opens a pack. Only what somebody can have more of is in it, counted with what the pack already holds. Nothing, if there is no such card left. */
export function drawPack({ id, keep, draw = keep }: Pack, has: Has, day: number, chance: Chance): Drawn[] {
  const taken = new Map<CardKey, number>()
  const left = (key: CardKey) => COPIES - has(key) - (taken.get(key) ?? 0)
  const pick = <T,>(list: readonly T[]) => list[Math.floor(chance() * list.length)]
  const take = (key: CardKey): Drawn => {
    taken.set(key, (taken.get(key) ?? 0) + 1)
    const isTarot = kindIn(key) === 'tarot' || kindIn(key) === 'wtarot'
    return isTarot && chance() < shop.goldenChance ? { card: key, golden: true } : { card: key }
  }
  if (id === 'chest') {
    return CHEST.flatMap((kind) => {
      const those = CARDS[kind].filter((key) => left(key) > 0)
      return those.length > 0 ? [take(pick(those))] : []
    })
  }
  const roomIn = (keys: readonly CardKey[]) => keys.reduce((sum, key) => sum + Math.max(0, left(key)), 0)
  const suited = () => oneGroup(SUITS.map((suit) => PLAYING.filter((key) => suitOf(key) === suit)), draw, roomIn, chance)
  // One of each suit, so what counts is in how many suits there is room.
  const ranked = () => oneGroup(RANKS.map((rank) => PLAYING.filter((key) => rankOf(key) === rank)), draw, (keys) => keys.filter((key) => left(key) > 0).length, chance)
  const isOnce = id === 'quad' || id === 'wquad'
  const from: readonly CardKey[] =
    id === 'tarot' || id === 'tarot2' ? CARDS.tarot.filter((key) => !isThemed(key))
    : id === 'burden' ? CARDS.tarot.filter(isThemed)
    : id === 'bday' ? CARDS.tarot.filter(isFromDay(day))
    : id.endsWith('suit') ? suited()
    : isOnce ? ranked()
    : id.endsWith('royal') ? PLAYING.filter(isHigh)
    : id === 'wnum' ? PLAYING.filter((key) => !isHigh(key))
    : id.endsWith('cards') || id.endsWith('cards2') ? PLAYING
    : KIND_IN[id] ? CARDS[KIND_IN[id]]
    : []
  const those = from.filter((key) => left(key) > 0)
  const drawn: Drawn[] = []
  while (drawn.length < draw && those.length > 0) {
    const at = Math.floor(chance() * those.length)
    drawn.push(take(those[at]))
    if (isOnce || left(those[at]) === 0) those.splice(at, 1)
  }
  return drawn
}
/** Whether there is anything left that could be in it. */
export const isEmpty = (pack: Pack, has: Has, day: number) => drawPack(pack, has, day, () => 0.5).length === 0
