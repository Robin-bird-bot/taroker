import { PERKS, TAROTS, type Slot, type Tarot } from '../../data'
import type { Rank, Suit } from '../../engine/cards'
import type { Change } from '../../games/warot/numbers'
import { itemText, spellText } from '../../games/warot/goods'
import { fits } from '../../games/warot/picks'
import type { Offer, OwnedTarot, Perk, PerkId, TarotId } from '../../games/warot/state'
import { rankName } from '../cards/catalogue'

/* Tarots and perks as the screen needs them: with their names, words and pictures. */

export interface PerkInfo {
  key: string
  id: PerkId
  name: string
  suit: Suit
  ranks: Rank[]
  /** On the card, and the exact rule. */
  short: string
  full: string
}
export interface SlotInfo {
  takes: Slot
  perk: PerkInfo | null
}
export interface TarotInfo {
  id: TarotId
  name: string
  tarot: Tarot
  slots: SlotInfo[]
}
export type OfferInfo = { tarot: TarotInfo; perk?: undefined } | { perk: PerkInfo; tarot?: undefined }

const words = new Map(PERKS.map((perk) => [perk.id, perk]))
const cards = new Map(TAROTS.warot.map((tarot) => [tarot.id, tarot]))

export function perkInfo({ key, id, ranks }: Perk): PerkInfo {
  const { name, suit, short, full } = words.get(id)!
  return { key, id, name, suit, ranks, short, full }
}
export const perkName = (id: PerkId) => words.get(id)!.name
export function tarotInfo({ id, perks }: OwnedTarot): TarotInfo {
  const tarot = cards.get(id)!
  return { id, name: tarot.name, tarot, slots: tarot.perkSlots.map((takes, i) => ({ takes, perk: perks[i] ? perkInfo(perks[i]) : null })) }
}
export const tarotName = (id: TarotId) => cards.get(id)!.name
export const offerInfo = (offer: Offer): OfferInfo => ('perk' in offer ? { perk: perkInfo(offer.perk) } : { tarot: tarotInfo({ id: offer.tarot, perks: [] }) })

const listed = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? ''))
/** "8", "8 and 10". */
export const rankList = (ranks: Rank[]) => listed(ranks.map(rankName))
/** "8s", "8s and Kings". */
export const allOf = (ranks: Rank[]) => listed(ranks.map((rank) => `${rankName(rank)}s`))
/** "Strong 8 and 10". */
export const perkTitle = (perk: PerkInfo) => `${perk.name} ${rankList(perk.ranks)}`
/** Whether a perk may go in this slot of a Tarot. */
export const fitsIn = (perk: PerkInfo, tarot: TarotId, slot: number) => fits(perk.id, tarot, slot)

/** The name of a card on offer, and what it does. */
export const offerTitle = ({ perk, tarot }: OfferInfo) => (perk ? perkTitle(perk) : tarot.name)
export const offerText = ({ perk, tarot }: OfferInfo) => (perk ? `${allOf(perk.ranks)}: ${perk.full}` : tarot.tarot.full)

/** One thing that changed a card's numbers. */
export interface ChangeInfo {
  perk?: PerkInfo
  tarot?: TarotInfo
  /** What it is called, whatever it is. */
  name: string
  attack: number
  defense: number
}
const WHERE = { next: 'beside it', play: 'in play', hand: 'in the hand' }
export function changeInfo({ from, attack, defense, where }: Change): ChangeInfo {
  const size = { attack, defense }
  if (from.by === 'tarot') {
    const tarot = tarotInfo({ id: from.id, perks: [] })
    return { tarot, name: tarot.name, ...size }
  }
  if (from.by === 'perk') {
    const perk = perkInfo(from.perk)
    return { perk, name: where ? `${perk.name} ${WHERE[where]}` : perk.name, ...size }
  }
  if (from.by === 'spell') return { name: spellText(from.id).name, ...size }
  if (from.by === 'item') return { name: itemText(from.id).name, ...size }
  return { name: from.by === 'floor' ? 'Never below 0' : from.by === 'wounds' ? 'Damage' : 'Something you cannot see', ...size }
}
