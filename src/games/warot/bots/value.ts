import { isJoker, RANKS, SUITS, type PlayingCard } from '../../../engine/cards'
import { packText } from '../goods'
import { fits } from '../picks'
import { perksIn, spellsIn, spellsOf, tarotsIn, warItemsIn } from '../settings'
import { PERK_IDS, TAROT_IDS, type OwnedTarot, type OwnKind, type Packed, type Perk, type TarotId, type Ware } from '../state'
import type { WarotView } from '../view'
import { cardWorth, rankWorth, valueOf } from './strength'
import { collects, collectsPerk, type Traits } from './style'

/*
 * What something is worth to one player, in gems: a card when there are few left, a perk that has somewhere to go and cards
 * to work on, one more spell among the many they have. It starts from what is in the data files and never asks for a name.
 */


/** What a player has and lacks. */
export interface Needs {
  view: WarotView
  /** What one more card is worth, whichever it is. */
  cards: number
  /** How many cards of each rank are left, Ace to King, or null if it cannot know. */
  left: number[] | null
  traits: Traits
  /** How well it knows what things are worth. */
  knows: number
}
export function needsOf(view: WarotView, traits: Traits = {}, knows = 1): Needs {
  const count = ({ cardsInDeck, cardsInHand }: WarotView['players'][number]) => cardsInDeck + cardsInHand
  const { step } = view
  return {
    view, cards: cardWorth(count(view.players[view.you]), knows),
    left: step && 'left' in step ? (step.left ?? null) : null,
    traits, knows,
  }
}

/** A perk needs a place on a Tarot, ranks nothing else changes yet, and cards of those ranks. */
export function perkValue({ view, left, traits, knows }: Needs, perk: Perk, more: TarotId[] = []): number {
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
  return valueOf('perk', perk.id, knows) * collectsPerk(traits, perk.id) * use * (isFree ? 1 : fitsAny ? 0.45 : 0.15)
}
/** What a Tarot is worth together with the perks on it. */
export const keptValue = ({ id, perks }: OwnedTarot, knows: number) => valueOf('tarot', id, knows) + perks.reduce((sum, perk) => sum + (perk ? valueOf('perk', perk.id, knows) : 0), 0)
export function tarotValue({ view, knows }: Needs, id: TarotId): number {
  const { tarots, spare } = view.players[view.you]
  if (tarots.some((tarot) => tarot.id === id)) return 0
  const places = [0, 1, 2].filter((slot) => spare.some((perk) => fits(perk.id, id, slot))).length
  const value = valueOf('tarot', id, knows) + 10 * places
  // Another one has to go for it.
  return tarots.length < view.settings.most ? value : Math.max(0, value - Math.min(...tarots.map((tarot) => keptValue(tarot, knows))))
}
/** Each spell more is used a little less often. */
export const tomeValue = ({ view, traits, knows }: Needs, id: string) => (collects(traits, 'spells') * valueOf('spell', id, knows) * 1.3) / (1 + view.goods.tomes.length / 14)
/** With more than this many there are never enough rounds to use them. */
const ENOUGH_ITEMS = 6
export function warItemValue({ view, traits, knows }: Needs, id: string): number {
  const { items } = view.goods
  const same = items.filter((item) => item === id).length
  return items.length >= ENOUGH_ITEMS ? 0 : collects(traits, 'items') * valueOf('item', id, knows) * (1 - (0.5 * items.length) / ENOUGH_ITEMS) * 0.8 ** same
}
export const cardValue = ({ cards, traits }: Needs, card: PlayingCard) => collects(traits, 'cards') * Math.max(5, cards + rankWorth(isJoker(card) ? 'joker' : card.rank))

/** One thing out of a pack. */
export function packedValue(needs: Needs, one: Packed): number {
  if ('card' in one) return cardValue(needs, one.card)
  if ('spell' in one) return tomeValue(needs, one.spell)
  return 'tarot' in one ? tarotValue(needs, one.tarot) : perkValue(needs, one.perk)
}
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
/** What one card of a kind is worth on average, if nobody knows which one it is. */
function usualValue(needs: Needs, kind: OwnKind): number {
  const { settings } = needs.view
  if (kind === 'tarot') return mean(tarotsIn(settings).map((id) => tarotValue(needs, id)))
  if (kind === 'perk') return mean(perksIn(settings).map((id) => perkValue(needs, { key: '', id, ranks: ['8'] })))
  return mean(kind === 'spell' ? spellsIn(settings).map(({ id, copies }) => copies * tomeValue(needs, id)) : warItemsIn(settings).map(({ id }) => warItemValue(needs, id)))
}
/** What a lot is worth. Nobody knows what is in a pack, so that goes by what is usually in one. */
export function wareValue(needs: Needs, ware: Ware): number {
  if ('cards' in ware) return ware.cards.reduce((sum, card) => sum + cardValue(needs, card), 0)
  if ('spell' in ware) return ware.copies * tomeValue(needs, ware.spell)
  if ('item' in ware) return warItemValue(needs, ware.item)
  if ('tarot' in ware) return tarotValue(needs, ware.tarot)
  if ('perk' in ware) return perkValue(needs, ware.perk)
  if ('each' in ware) return usualValue(needs, ware.each)
  const pack = packText(ware.pack)
  const { view } = needs
  /** Everything that can be in it, each as often as it usually is. */
  const all =
    pack.of === 'card' ? (pack.suits ?? SUITS).flatMap((suit) => (pack.ranks ?? RANKS).map((rank) => cardValue(needs, { rank, suit } as PlayingCard)))
    : pack.of === 'spell' ? spellsOf(view.settings, pack).flatMap(({ id, copies }) => Array.from({ length: pack.stars ? 1 : copies }, () => tomeValue(needs, id)))
    : pack.of === 'tarot' ? TAROT_IDS.map((id) => tarotValue(needs, id)).filter((value) => value > 0)
    : PERK_IDS.map((id) => perkValue(needs, { key: '', id, ranks: ['8'] }))
  if (all.length === 0) return 0
  // Of more than one keeps, the best are taken: so many of everything there is, from the top.
  const best = all.sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil((all.length * ware.count) / (ware.see ?? ware.count))))
  return (ware.count * best.reduce((sum, value) => sum + value, 0)) / best.length
}
