import { WAROT_ECONOMY } from '../../../data'
import { isJoker, RANKS, type PlayingCard } from '../../../engine/cards'
import { strength } from '../cards'
import { packText } from '../goods'
import { fits } from '../picks'
import { spellsOf } from '../settings'
import { type Packed, type Perk, type TarotId, type Ware } from '../state'
import type { WarotView } from '../view'
import { gameChance } from './position'
import { itemValue, spellValue } from './strength'
import { collects, collectsPerk, type Traits } from './style'

/*
 * What something is worth to one player, in gems: a card when there are few left, a perk that has somewhere to go and cards
 * to work on, one more spell among the many they have. It starts from what is in the data files and never asks for a name.
 */

const { botValues: USUAL } = WAROT_ECONOMY

/** What one more card does for the chance to win, compared to the middle of a game. */
const MIDDLE = 20
const cardGain = (mine: number, theirs: number) => gameChance(mine + 1, theirs) - gameChance(mine, theirs)

/** How good a card is next to any other: 1 is usual. */
export function quality(card: PlayingCard): number {
  const appeal = isJoker(card) ? 7.5 : card.rank === 'A' ? 13 : card.rank === '2' ? 6.5 : strength(card.rank)
  return 0.3 + appeal / 11
}

/** What a player has and lacks. */
export interface Needs {
  view: WarotView
  /** What a card is worth, next to the middle of a game. */
  cards: number
  /** How many cards of each rank are left, Ace to King, or null if it cannot know. */
  left: number[] | null
  traits: Traits
}
export function needsOf(view: WarotView, traits: Traits = {}): Needs {
  const count = ({ cardsInDeck, cardsInHand }: WarotView['players'][number]) => cardsInDeck + cardsInHand
  const others = view.players.filter((_, seat) => seat !== view.you && seat < view.players.length).map(count).filter((left) => left > 0)
  const theirs = others.length > 0 ? others.reduce((sum, left) => sum + left, 0) / others.length : MIDDLE
  const { step } = view
  return {
    view, cards: Math.min(2.5, cardGain(Math.max(1, count(view.players[view.you])), theirs) / cardGain(MIDDLE, MIDDLE)),
    left: step && 'left' in step ? (step.left ?? null) : null,
    traits,
  }
}

/** A perk needs a place on a Tarot, ranks nothing else changes yet, and cards of those ranks. */
export function perkValue({ view, left, traits }: Needs, perk: Perk, more: TarotId[] = []): number {
  const { tarots, spare } = view.players[view.you]
  const on = [...tarots, ...more.map((id) => ({ id, perks: [null, null, null] }))]
  const isFree = on.some((tarot) => tarot.perks.some((old, slot) => !old && fits(perk.id, tarot.id, slot)))
  const fitsAny = isFree || on.some((tarot) => tarot.perks.some((_, slot) => fits(perk.id, tarot.id, slot)))
  const taken = [...tarots.flatMap(({ perks }) => perks), ...spare].flatMap((old) => old?.ranks ?? [])
  const isOneOfMany = (rank: string) => !(rank === 'Q' && tarots.some(({ id }) => id === 'lovers')) && taken.includes(rank as Perk['ranks'][number])
  const counted = perk.ranks.filter((rank) => !isOneOfMany(rank))
  const all = left?.reduce((sum, count) => sum + count, 0) ?? 0
  // One card of thirteen is what a single rank usually has.
  const share = left && all > 0 ? counted.reduce((sum, rank) => sum + left[RANKS.indexOf(rank)], 0) / all : counted.length / 13
  const use = Math.min(1.8, 0.25 + 0.75 * Math.sqrt(share * 13 / 1.5))
  return USUAL.perk * collectsPerk(traits, perk.id) * use * (isFree ? 1 : fitsAny ? 0.45 : 0.15)
}
export function tarotValue({ view }: Needs, id: TarotId): number {
  const { tarots, spare } = view.players[view.you]
  if (tarots.some((tarot) => tarot.id === id)) return 0
  const places = [0, 1, 2].filter((slot) => spare.some((perk) => fits(perk.id, id, slot))).length
  return (USUAL.tarot + 10 * places) * (tarots.length < view.settings.most ? 1 : 0.25)
}
/** Each spell more is used a little less often. */
export const tomeValue = ({ view, traits }: Needs, id: string) => collects(traits, 'spells') * spellValue(id) / (1 + view.goods.tomes.length / 14)
/** With more than this many there are never enough rounds to use them. */
const ENOUGH_ITEMS = 6
export function warItemValue({ view, traits }: Needs, id: string): number {
  const { items } = view.goods
  const same = items.filter((item) => item === id).length
  return items.length >= ENOUGH_ITEMS ? 0 : collects(traits, 'items') * itemValue(id) * (1 - (0.5 * items.length) / ENOUGH_ITEMS) * 0.8 ** same
}
export const cardValue = ({ cards, traits }: Needs, card: PlayingCard) => USUAL.card * collects(traits, 'cards') * quality(card) * cards

/** One thing out of a pack. */
export function packedValue(needs: Needs, one: Packed): number {
  if ('card' in one) return cardValue(needs, one.card)
  if ('spell' in one) return tomeValue(needs, one.spell)
  return 'tarot' in one ? tarotValue(needs, one.tarot) : perkValue(needs, one.perk)
}
/** What a lot is worth. Nobody knows what is in a pack, so that goes by what is usually in one. */
export function wareValue(needs: Needs, ware: Ware): number {
  if ('cards' in ware) return ware.cards.reduce((sum, card) => sum + cardValue(needs, card), 0)
  if ('spell' in ware) return ware.copies * tomeValue(needs, ware.spell)
  if ('item' in ware) return warItemValue(needs, ware.item)
  if ('tarot' in ware) return tarotValue(needs, ware.tarot)
  if ('perk' in ware) return perkValue(needs, ware.perk)
  const pack = packText(ware.pack)
  const { view } = needs
  const more = pack.of === 'card' ? needs.cards : 1
  if (pack.of === 'spell') {
    const list = spellsOf(view.settings, pack).map(({ id }) => tomeValue(needs, id)).sort((a, b) => b - a)
    const some = list.slice(0, Math.max(1, Math.ceil(list.length / (ware.see ? 2 : 1))))
    return list.length > 0 ? (ware.count * some.reduce((sum, value) => sum + value, 0)) / some.length : 0
  }
  if (pack.of === 'tarot') return (view.players[view.you].tarots.length < view.settings.most ? 1 : 0.25) * USUAL.tarot
  return pack.botValueEach * ware.count * more
}
