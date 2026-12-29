import type { RitualText } from '../../data'
import { RANKS, type PlayingCard, type Rank, type Suit } from '../../engine/cards'
import { isBlind, isBlindKey, keyOf, unseen, type TableCard } from '../../games/taroker/cards'
import type { ConstellationId } from '../../games/taroker/constellations'
import { tarotOf, type HeldTarot, type RitualId } from '../../games/taroker/state'
import type { PublicPending } from '../../games/taroker/view'
import type { TarokerScene } from './tableData'
import { nextWantOf, wantsOf } from './wants'
import { asItem, cardName, rankName, suitName, type AnyCard } from '../cards/catalogue'
import { rankWord, ritualCard, skyCard, tarotCard, tarotName, type SkyInfo } from './words'

/* What a Tarot or a Ritual is asking you, ready to be laid out over the darkened table. */

/** A card with a name nothing else on the table has. */
export interface NamedCard {
  id: string
  item: AnyCard
  /** For screen readers: "Queen of Cups". */
  name: string
}

/** The Tarot or the Ritual that is waiting for you, and what it wants. */
export interface Worker {
  ritual?: RitualText
  tarot?: AnyCard
  name: string
  wants: string
}

interface Asked {
  /** Different for every question, so that a new one starts with nothing picked. */
  id: string
  /** The Tarot or Ritual that asks, and what it wants. */
  worker: Worker
  /** What it wants once one card has been picked, if that is something else. */
  next?: string
}
/** Cards to pick from. */
export interface CardChoice extends Asked {
  of: 'cards'
  cards: NamedCard[]
  /**
   * - `take`: a click takes one, and that is all
   * - `cross`: a click crosses one out, and Done finishes
   * - `raise`: a click picks one, and Done finishes
   * - `swap`: two rows. A click on one card and then on another makes them change places, and Done finishes
   * - `into`: the first click takes one, the second what it turns into
   */
  pick: 'take' | 'cross' | 'raise' | 'swap' | 'into'
  /** How many can be picked. */
  least: number
  most: number
  /** The most in one row, if there is a limit. */
  perRow?: number
  /** Where they come from before they lie there. */
  from: 'fan' | 'deck' | 'piles' | 'seat' | 'nowhere'
  /** The player whose they are. */
  seat?: number
  /** A circle of runes turns behind them. */
  hasCircle?: boolean
}
export type TableChoice = CardChoice | (Asked & { of: 'rituals'; rituals: RitualText[] }) | (Asked & { of: 'skies'; skies: SkyInfo[] })

export const face = (card: TableCard): NamedCard => {
  if (isBlind(card)) return { id: keyOf(card), item: { kind: 'back', id: 'back', of: 'playing' }, name: 'A card you cannot see' }
  const item = asItem(card)
  return { id: keyOf(card), item, name: cardName(item) }
}
export const tarotFace = (id: HeldTarot): Pick<NamedCard, 'item' | 'name'> => ({ item: { kind: 'tarot', id: tarotOf(id), tarot: tarotCard(id) }, name: tarotName(id) })
/** One card stands for a whole rank or suit. */
const standIn = (id: string, card: PlayingCard, name: string): NamedCard => ({ id, item: asItem(card), name })

/** Highest first, with the Ace on top. */
const HIGH_FIRST = ['A', ...RANKS.slice(1).reverse()] as Rank[]

/** What you are being asked, unless it is a player: then you point at one on the table. Nobody sees what another player is choosing from. */
export function choice(view: TarokerScene): TableChoice | null {
  const { pending } = view
  if (pending?.seat !== view.you) return null
  if (pending.type === 'pick') return ritualChoice(view, pending)
  const { tarot } = pending
  const worker = { tarot: tarotFace(tarot).item, name: tarotName(tarot), wants: tarotCard(tarot).full }
  const shared = { id: `${tarot}-${view.log.length}`, worker, of: 'cards' as const }
  if (pending.type === 'rank') {
    // One card stands for all of its rank.
    const cards = pending.ranks.map((rank) => ({ ...face(view.hand.find((card) => 'rank' in card && card.rank === rank)!), name: rankWord(rank, 2) }))
    return { ...shared, cards: cards.reverse(), pick: 'take', least: 1, most: 1, from: 'fan' }
  }
  const isOne = pending.pick === 'keep-one'
  return {
    ...shared,
    cards: pending.cards.map(face),
    pick: isOne ? 'take' : 'cross',
    least: isOne ? 1 : 0,
    most: isOne ? 1 : pending.cards.length,
    from: 'deck',
    ...(tarot === 'high-priestess' && { perRow: 3, hasCircle: true }),
  }
}

/** A Ritual at work. Some want one thing, and then another. */
export const ritualWorker = (id: RitualId, wants = wantsOf(id)): Worker => ({ ritual: ritualCard(id), name: ritualCard(id).name, wants })

/** Tome of Dimensions asks which cards to keep. Anything else that asks about your hand throws cards away. */
const TOME_OF_DIMENSIONS = 243

function ritualChoice(view: TarokerScene, pending: Extract<PublicPending, { type: 'pick' }>): TableChoice | null {
  const { ritual: id, of, options, min: least, max: most } = pending
  const asked = { id: `${id}-${view.log.length}-${of}-${options.join()}`, worker: ritualWorker(id) }
  const cards = { ...asked, of: 'cards' as const, least, most }
  switch (of) {
    case 'players':
      return null
    case 'ranks':
      return {
        ...cards, pick: most === 1 ? 'take' : 'raise', from: 'nowhere',
        cards: HIGH_FIRST.filter((rank) => options.includes(rank)).map((rank) => standIn(rank, { suit: 'swords', rank }, rankName(rank))),
      }
    case 'suits':
      return {
        ...cards, next: nextWantOf(id), pick: most === 1 ? 'take' : 'into', from: 'nowhere',
        cards: (options as Suit[]).map((suit) => standIn(suit, { suit, rank: 'A' }, suitName(suit))),
      }
    case 'tarots':
      return { ...cards, pick: 'take', from: 'seat', seat: pending.from, cards: (options as HeldTarot[]).map((tarot) => ({ id: tarot, ...tarotFace(tarot) })) }
    case 'rituals':
      return { ...asked, of: 'rituals', rituals: options.map((option) => ritualCard(Number(option))) }
    case 'constellations':
      return { ...asked, of: 'skies', skies: options.map((option) => skyCard(option as ConstellationId)) }
    case 'hand': {
      const isKept = id === TOME_OF_DIMENSIONS
      return { ...cards, pick: most === 1 ? 'take' : isKept ? 'raise' : 'cross', from: 'fan', cards: options.flatMap((key) => (isBlindKey(key) ? unseen(key) : (pending.cards.find((card) => keyOf(card) === key) ?? []))).map(face) }
    }
    case 'deck':
      return { ...cards, pick: 'swap', from: 'deck', perRow: options.length / 2, cards: pending.cards.map(face) }
    case 'pile':
      return {
        ...cards, pick: 'take', from: 'piles',
        cards: [{ ...face(pending.cards[0]), id: 'discards' }, { id: 'draw', item: { kind: 'back', id: 'back', of: 'playing' }, name: 'Draw a card' }],
      }
  }
}
