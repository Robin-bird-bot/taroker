import type { RitualText } from '../../data'
import { RANKS, type PlayingCard, type Rank, type Suit } from '../../engine/cards'
import { keyOf, type TableCard } from '../../games/taroker/cards'
import type { ConstellationId } from '../../games/taroker/constellations'
import { tarotOf, type HeldTarot } from '../../games/taroker/state'
import type { PublicPending, TarokerView } from '../../games/taroker/view'
import { asItem, cardName, rankName, suitName, type AnyCard } from '../cards/catalogue'
import { rankWord, ritualCard, ritualName, skyCard, tarotCard, tarotName, type SkyInfo } from './words'

/* What a Tarot or a Ritual is asking you, ready to be laid out over the darkened table. */

/** A card with a name nothing else on the table has. */
export interface NamedCard {
  id: string
  item: AnyCard
  /** For screen readers: "Queen of Cups". */
  name: string
}

interface Asked {
  /** Different for every question, so that a new one starts with nothing picked. */
  id: string
  /** The Tarot or Ritual that asks. */
  tarot?: string
  ritual?: RitualText
  /** For screen readers. */
  label: string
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
}
export type TableChoice = CardChoice | (Asked & { of: 'rituals'; rituals: RitualText[] }) | (Asked & { of: 'skies'; skies: SkyInfo[] })

export const face = (card: TableCard): NamedCard => {
  const item = asItem(card)
  return { id: keyOf(card), item, name: cardName(item) }
}
export const tarotFace = (id: HeldTarot): Pick<NamedCard, 'item' | 'name'> => ({ item: { kind: 'tarot', id: tarotOf(id), tarot: tarotCard(id) }, name: tarotName(id) })
/** One card stands for a whole rank or suit. */
const standIn = (id: string, card: PlayingCard, name: string): NamedCard => ({ id, item: asItem(card), name })

/** Highest first, with the Ace on top. */
const HIGH_FIRST = ['A', ...RANKS.slice(1).reverse()] as Rank[]

/** What you are being asked, unless it is a player: then you point at one on the table. Nobody sees what another player is choosing from. */
export function choice(view: TarokerView): TableChoice | null {
  const { pending } = view
  if (pending?.seat !== view.you) return null
  if (pending.type === 'pick') return ritualChoice(view, pending)
  const { tarot } = pending
  const shared = { id: `${tarot}-${view.log.length}`, tarot, of: 'cards' as const }
  if (pending.type === 'rank') {
    // One card stands for all of its rank.
    const cards = pending.ranks.map((rank) => ({ ...face(view.hand.find((card) => 'rank' in card && card.rank === rank)!), name: rankWord(rank, 2) }))
    return { ...shared, label: `${tarotName(tarot)}: pick a rank`, cards: cards.reverse(), pick: 'take', least: 1, most: 1, from: 'fan' }
  }
  const isOne = pending.pick === 'keep-one'
  return {
    ...shared,
    label: `${tarotName(tarot)}: ${isOne ? 'pick a card to keep' : 'cross out cards to discard'}`,
    cards: pending.cards.map(face),
    pick: isOne ? 'take' : 'cross',
    least: isOne ? 1 : 0,
    most: isOne ? 1 : pending.cards.length,
    from: 'deck',
    ...(tarot === 'high-priestess' && { perRow: 3 }),
  }
}

/** Tome of Dimensions asks which cards to keep. Anything else that asks about your hand throws cards away. */
const TOME_OF_DIMENSIONS = 243

function ritualChoice(view: TarokerView, pending: Extract<PublicPending, { type: 'pick' }>): TableChoice | null {
  const { ritual: id, of, options, min: least, max: most } = pending
  const ask = (what: string) => ({ id: `${id}-${view.log.length}-${of}-${options.join()}`, ritual: ritualCard(id), label: `${ritualName(id)}: ${what}` })
  const some = (what: string) => (least === 1 ? `a ${what}` : `${least} ${what}s`)
  const cards = { of: 'cards' as const, least, most }
  switch (of) {
    case 'players':
      return null
    case 'ranks':
      return {
        ...ask(`pick ${some('rank')}`), ...cards, pick: most === 1 ? 'take' : 'raise', from: 'nowhere',
        cards: HIGH_FIRST.filter((rank) => options.includes(rank)).map((rank) => standIn(rank, { suit: 'swords', rank }, rankName(rank))),
      }
    case 'suits':
      return {
        ...ask(most === 1 ? 'pick a suit' : 'pick a suit, and then the one it turns into'), ...cards, pick: most === 1 ? 'take' : 'into', from: 'nowhere',
        cards: (options as Suit[]).map((suit) => standIn(suit, { suit, rank: 'A' }, suitName(suit))),
      }
    case 'tarots':
      return { ...ask('pick a Tarot to copy'), ...cards, pick: 'take', from: 'seat', seat: pending.from, cards: (options as HeldTarot[]).map((tarot) => ({ id: tarot, ...tarotFace(tarot) })) }
    case 'rituals':
      return { ...ask('pick a Ritual'), of: 'rituals', rituals: options.map((option) => ritualCard(Number(option))) }
    case 'constellations':
      return { ...ask('pick a Constellation'), of: 'skies', skies: options.map((option) => skyCard(option as ConstellationId)) }
    case 'hand': {
      const isKept = id === TOME_OF_DIMENSIONS
      const what = most === 1 ? 'pick a card to discard' : isKept ? 'pick cards to keep' : 'cross out cards to discard'
      return { ...ask(what), ...cards, pick: most === 1 ? 'take' : isKept ? 'raise' : 'cross', from: 'fan', cards: pending.cards.map(face) }
    }
    case 'deck':
      return { ...ask('put the top and the bottom of your draw pile in order'), ...cards, pick: 'swap', from: 'deck', perRow: options.length / 2, cards: pending.cards.map(face) }
    case 'pile':
      return {
        ...ask('take the discarded card, or draw'), ...cards, pick: 'take', from: 'piles',
        cards: [{ ...face(pending.cards[0]), id: 'discards' }, { id: 'draw', item: { kind: 'back', id: 'back', of: 'playing' }, name: 'Draw a card' }],
      }
  }
}
