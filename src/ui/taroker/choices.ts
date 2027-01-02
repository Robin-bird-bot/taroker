import type { RitualText } from '../../data'
import { isJoker, RANKS, type PlayingCard, type Rank, type Suit } from '../../engine/cards'
import { isBlind, isBlindKey, keyOf, unseen, type TableCard } from '../../games/taroker/cards'
import type { ConstellationId } from '../../games/taroker/constellations'
import { handsFrom } from '../../games/taroker/scoring'
import { tarotOf, type HeldTarot, type RitualId, type TarotPick } from '../../games/taroker/state'
import { settingNow, type PublicPending, type TarokerView } from '../../games/taroker/view'
import { handKey, seatKey, spotKey } from './spots'
import type { TarokerScene } from './tableData'
import { nextWantOf, skyWants, tarotWants, wantsOf } from './wants'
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
  /** Or the Constellation. */
  sky?: SkyInfo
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
  /** `isMuted`: shown with the others, but not to be picked. */
  cards: (NamedCard & { isMuted?: boolean })[]
  /**
   * - `take`: a click takes one, and that is all
   * - `cross`: a click crosses one out, and Done finishes
   * - `raise`: a click picks one, and Done finishes
   * - `swap`: two rows. A click on one card and then on another makes them change places, and Done finishes
   * - `order`: one row. Two clicks make cards change places here too, and the first card is the next one
   * - `into`: the first click takes one, the second what it turns into
   * - `offer`: the cards are only shown. There are buttons to answer with
   */
  pick: 'take' | 'cross' | 'raise' | 'swap' | 'order' | 'into' | 'offer'
  offers?: { id: string; name: string }[]
  /** How many can be picked. */
  least: number
  most: number
  /** The most in one row, if there is a limit. */
  perRow?: number
  /** Where they come from before they lie there. */
  from: 'fan' | 'deck' | 'piles' | 'seat' | 'table' | 'nowhere'
  /** The player whose they are. */
  seat?: number
  /** Where they lie on the table, by their id: see `spotKey`. */
  spots?: Record<string, string>
  /** A circle of runes turns behind them. */
  hasCircle?: boolean
}
export type TableChoice = CardChoice | (Asked & { of: 'rituals'; rituals: RitualText[]; isAny?: boolean }) | (Asked & { of: 'skies'; skies: SkyInfo[] })

export const face = (card: TableCard): NamedCard => {
  if (isBlind(card)) return { id: keyOf(card), item: { kind: 'back', id: 'back', of: 'playing' }, name: 'A card you cannot see' }
  const item = asItem(card)
  return { id: keyOf(card), item, name: cardName(item) }
}
/** `owner`: the seat of whoever played it, or has it. */
export const tarotFace = (id: HeldTarot, owner?: number): Pick<NamedCard, 'item' | 'name'> => ({ item: { kind: 'tarot', id: tarotOf(id), tarot: tarotCard(id), ...(owner !== undefined && { owner }) }, name: tarotName(id) })
/** One card stands for a whole rank or suit. */
const standIn = (id: string, card: PlayingCard, name: string): NamedCard => ({ id, item: asItem(card), name })

/** Highest first, with the Ace on top. */
const HIGH_FIRST = ['A', ...RANKS.slice(1).reverse()] as Rank[]
const rankCards = (options: string[]) => HIGH_FIRST.filter((rank) => options.includes(rank)).map((rank) => standIn(rank, { suit: 'swords', rank }, rankName(rank)))
const suitCards = (options: string[]) => (options as Suit[]).map((suit) => standIn(suit, { suit, rank: 'A' }, suitName(suit)))
/** Cards of your own hand, also those you cannot see. */
const ownCards = (options: string[], cards: TableCard[]) => options.flatMap((key) => (isBlindKey(key) ? unseen(key) : (cards.find((card) => keyOf(card) === key) ?? []))).map(face)
const DRAW: NamedCard = { id: 'draw', item: { kind: 'back', id: 'back', of: 'playing' }, name: 'Draw a card' }

/**
 * Players and whole hands are picked where they are. Gives what can be pointed at, and the answer that each stands for.
 * Null while nothing like that is asked of you.
 */
export function pointing({ pending, you, players }: Pick<TarokerScene, 'pending' | 'you' | 'players'>): Map<string, string> | null {
  if (pending?.type !== 'pick' || pending.seat !== you) return null
  const { of, options } = pending
  if (of === 'players') return new Map(options.map((seat) => [seatKey(Number(seat)), seat]))
  return of === 'hands' ? new Map(options.map((id) => [handKey(you, players[you].played.findIndex((hand) => String(hand.id) === id)), id])) : null
}
/** Where on the table the cards lie that can be picked. */
function lying(players: TarokerScene['players'], { on, options }: TarotPick): Record<string, string> {
  const hand = players[on!.seat].played.findIndex(({ id }) => id === on!.id)
  const cards = players[on!.seat].played[hand]?.cards ?? []
  return Object.fromEntries(options.map((key) => [key, spotKey({ seat: on!.seat, hand, card: cards.findIndex(({ card }) => keyOf(card) === key) })]))
}

/** What you are being asked, unless it is a player: then you point at one on the table. Nobody sees what another player is choosing from. */
export function choice(view: TarokerScene): TableChoice | null {
  const { pending } = view
  if (pending?.seat !== view.you) return null
  if (pending.type === 'pick') return pending.tarot ? themedChoice(view, pending) : pending.sky ? skyChoice(view, pending) : ritualChoice(view, pending)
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

type Asking = Extract<PublicPending, { type: 'pick' }>
/** What each button says when a Tarot offers two things. */
const OFFERS: Record<string, string> = {
  new: 'Keep these', old: 'Take mine back',
  again: 'Guess again', stop: 'Stop',
  bet: 'The bet card', drawn: 'What you drew',
}
/** What is picked for these is thrown away, so it is crossed out. */
const THROWS = ['celestial-justice', 'celestial-magician', 'celestial-moon']

/** What the cards picked so far come to, where that is not plain to see. Corrupted Tower: the hand they make with one of the cards there. */
export function comesTo(view: TarokerView, picks: string[]): { text: string; isNo: boolean } | null {
  const { pending, you, players, hand, constellation } = view
  if (pending?.type !== 'pick' || pending.tarot !== 'corrupted-tower' || pending.seat !== you || picks.length === 0) return null
  const cards = hand.filter((card) => picks.includes(keyOf(card)))
  const there = players[you].played.find(({ id }) => id === pending.on!.id)?.cards ?? []
  const made = there.flatMap(({ card }) => (isJoker(card) ? [] : handsFrom([card, ...cards], constellation, settingNow(view)).slice(0, 1)))
  if (made.length === 0) return { text: 'Those make no hand with any card there', isNo: true }
  const best = made.reduce((one, other) => (other.total > one.total ? other : one))
  return { text: `With a card there: ${best.name}`, isNo: false }
}

/** A themed Tarot asks. */
function themedChoice({ players, log }: TarokerScene, pending: Extract<Asking, { tarot: string }>): TableChoice | null {
  const { tarot, step, of, options, min: least, max: most, cards: shown, isOrder } = pending
  const asked = { id: `${tarot}-${log.length}-${step}-${options.join()}`, worker: { tarot: tarotFace(tarot).item, name: tarotName(tarot), wants: tarotWants(pending) } }
  const cards = { ...asked, of: 'cards' as const, least, most }
  const some = THROWS.includes(tarot) ? 'cross' : 'raise'
  switch (of) {
    case 'ranks':
      return { ...cards, pick: 'take', from: 'nowhere', cards: rankCards(options) }
    case 'suits':
      return { ...cards, pick: 'take', from: 'nowhere', cards: suitCards(options) }
    case 'tarots':
      return { ...cards, pick: 'order', from: 'nowhere', cards: (options as HeldTarot[]).map((held) => ({ id: held, ...tarotFace(held) })) }
    case 'rituals':
      return { ...asked, of: 'rituals', rituals: options.map((option) => ritualCard(Number(option))), isAny: true }
    case 'hand':
      return { ...cards, pick: least === 1 && most === 1 ? 'take' : some, from: 'fan', cards: ownCards(options, shown) }
    case 'deck':
      return { ...cards, pick: isOrder ? 'order' : some, from: 'deck', cards: shown.map((card) => ({ ...face(card), isMuted: !options.includes(keyOf(card)) })) }
    case 'table':
      return { ...cards, pick: least === 1 && most === 1 ? 'take' : 'raise', from: 'table', spots: lying(players, pending), cards: shown.map(face) }
    case 'offer':
      if (options.includes('draw')) return { ...cards, pick: 'take', from: 'piles', cards: [...shown.map((card) => ({ ...face(card), id: 'discard' })), DRAW] }
      return { ...cards, pick: 'offer', from: step === 'keep' ? 'deck' : 'fan', cards: shown.map(face), offers: options.map((id) => ({ id, name: OFFERS[id] })) }
    default:
      return null
  }
}

type SkyAsking = Extract<Asking, { sky: ConstellationId }>
export const skyWorker = ({ sky, min }: Pick<SkyAsking, 'sky' | 'min'>): Worker => ({ sky: skyCard(sky), name: skyCard(sky).name, wants: skyWants(sky, min) })
/** The Constellation asks: for a rank, or for cards to part with. */
function skyChoice(view: TarokerScene, pending: SkyAsking): TableChoice {
  const { sky, of, options, min: least, max: most, cards } = pending
  const asked = { id: `${sky}-${view.log.length}-${options.join()}`, worker: skyWorker(pending), of: 'cards' as const, least, most }
  if (of === 'ranks') return { ...asked, pick: 'take', from: 'nowhere', cards: rankCards(options) }
  return { ...asked, pick: 'cross', from: 'fan', cards: ownCards(options, cards) }
}

function ritualChoice(view: TarokerScene, pending: Extract<Asking, { ritual: number }>): TableChoice | null {
  const { ritual: id, of, options, min: least, max: most } = pending
  const asked = { id: `${id}-${view.log.length}-${of}-${options.join()}`, worker: ritualWorker(id) }
  const cards = { ...asked, of: 'cards' as const, least, most }
  switch (of) {
    case 'players':
      return null
    case 'ranks':
      return { ...cards, pick: most === 1 ? 'take' : 'raise', from: 'nowhere', cards: rankCards(options) }
    case 'suits':
      return { ...cards, next: nextWantOf(id), pick: most === 1 ? 'take' : 'into', from: 'nowhere', cards: suitCards(options) }
    case 'tarots':
      return { ...cards, pick: 'take', from: 'seat', seat: pending.from, cards: (options as HeldTarot[]).map((tarot) => ({ id: tarot, ...tarotFace(tarot, pending.from) })) }
    case 'rituals':
      return { ...asked, of: 'rituals', rituals: options.map((option) => ritualCard(Number(option))) }
    case 'constellations':
      return { ...asked, of: 'skies', skies: options.map((option) => skyCard(option as ConstellationId)) }
    case 'hand': {
      const isKept = id === TOME_OF_DIMENSIONS
      return { ...cards, pick: most === 1 ? 'take' : isKept ? 'raise' : 'cross', from: 'fan', cards: ownCards(options, pending.cards) }
    }
    case 'deck':
      return { ...cards, pick: 'swap', from: 'deck', perRow: options.length / 2, cards: pending.cards.map(face) }
    case 'pile':
      return { ...cards, pick: 'take', from: 'piles', cards: [{ ...face(pending.cards[0]), id: 'discards' }, DRAW] }
    default:
      return null
  }
}
