import { cardId, everyPlayingCard, isJoker, type PlayingCard } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { NORMAL, type WarotSettings } from './settings'
import { hasTarot, withPlayer, type Lot, type Offer, type OwnKind, type PerkId, type Player, type TarotId, type Ware, type WarotState } from './state'

/*
 * Decks that the players bring themselves. What may be in one, and who owns what, is checked before the game
 * (`src/profile/decks.ts`): here it is only played with. The 30 playing cards are the draw pile. From the rest come the first
 * Tarot, the free picks and what everybody sees in the lots of an auction, and a copy that somebody took is gone from it.
 */

/** How many of each card are in somebody's deck. What is not in it is left out. */
export interface OwnDeck {
  tarots: Partial<Record<TarotId, number>>
  perks: Partial<Record<PerkId, number>>
  spells: Record<string, number>
  items: Record<string, number>
  /** By their `cardId`, and all Jokers together as "joker". */
  cards: Record<string, number>
}
/** What is left of it: the copies nobody has taken yet. */
export type OwnCards = Omit<OwnDeck, 'cards'>

/** The settings of a game in which everyone brings a deck. What is in the decks is not for the settings to say. */
export const withDecks = (settings: WarotSettings): WarotSettings => {
  const { deck, joke, tar, perk, spell, field, off: { tarots, perks, spells, warItems } } = NORMAL
  return { ...settings, decks: true, deck, joke, tar, perk, spell, field, off: { ...settings.off, tarots, perks, spells, warItems } }
}

const SUITED = everyPlayingCard().filter((card) => !isJoker(card))
/** Every playing card of a deck, in order. Half of the Jokers are red and half of them black. */
export const cardsOf = ({ cards }: OwnDeck): PlayingCard[] => [
  ...SUITED.flatMap((card) => Array<PlayingCard>(cards[cardId(card)] ?? 0).fill(card)),
  ...Array.from({ length: cards.joker ?? 0 }, (_, i): PlayingCard => ({ joker: i < (cards.joker ?? 0) / 2 ? 1 : 2 })),
]

const PART = { tarot: 'tarots', perk: 'perks', spell: 'spells', item: 'items' } as const satisfies Record<OwnKind, keyof OwnCards>
const idOf = (ware: Ware | Offer): string | null => ('tarot' in ware ? ware.tarot : 'perk' in ware ? ware.perk.id : 'spell' in ware ? ware.spell : 'item' in ware ? ware.item : null)
/** Each copy by itself. */
export const copiesIn = (own: OwnCards, kind: OwnKind): string[] => Object.entries(own[PART[kind]]).flatMap(([id, count = 0]) => Array<string>(count).fill(id))

/** What somebody sees in a lot: a card of their own deck, or the same as everybody. */
export const seenBy = ({ ware, theirs }: Pick<Lot, 'ware' | 'theirs'>, seat: Seat): Ware => theirs?.[seat] ?? ware
/** What somebody sees in lots that are still to be settled. Those copies are spoken for. */
export const waitingFor = (state: Pick<WarotState, 'auction' | 'unsold'>, seat: Seat): Ware[] =>
  [...(state.auction && state.auction.stage !== 'over' ? state.auction.lots : []), ...(state.unsold ?? [])].map((lot) => seenBy(lot, seat))

/** Every copy of a kind that can turn up for somebody now. Empty when there is none, or when they have not brought a deck. Nobody is offered a Tarot twice. */
export function leftFor(state: WarotState, seat: Seat, kind: OwnKind): string[] {
  const player = state.players[seat]
  if (!player.own) return []
  const waiting = waitingFor(state, seat).flatMap((ware) => idOf(ware) ?? [])
  const left = copiesIn(player.own, kind)
  if (kind === 'tarot') return left.filter((id) => !hasTarot(player, id as TarotId) && !waiting.includes(id))
  for (const id of waiting) if (left.includes(id)) left.splice(left.indexOf(id), 1)
  return left
}

/** The player without one copy of this. What did not come from their deck is not in it, and then nothing changes. */
export function without<P extends Pick<Player, 'own'>>(player: P, ware: Ware | Offer): P {
  const { own } = player
  const kind = (Object.keys(PART) as OwnKind[]).find((each) => each in ware)
  const id = idOf(ware)
  if (!own || !kind || id === null) return player
  const { [id]: count = 0, ...others } = own[PART[kind]] as Record<string, number>
  return count > 0 ? { ...player, own: { ...own, [PART[kind]]: count > 1 ? { ...others, [id]: count - 1 } : others } } : player
}
/** Somebody has taken a card of their deck. */
export const taken = (state: WarotState, seat: Seat, ware: Ware | Offer): WarotState => withPlayer(state, seat, { own: without(state.players[seat], ware).own })
