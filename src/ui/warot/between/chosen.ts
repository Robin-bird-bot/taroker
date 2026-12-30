import { fitsIn, type OfferInfo, type PerkInfo, type TarotInfo } from '../info'

/** What is picked or pointed at: one of your Tarots, a perk in one of its slots, a loose perk or one to choose, or a Tarot to choose. */
export type Chosen = { tarot: string } | { tarot: string; slot: number } | { perk: string } | { offer: string }
export const isSame = (one: Chosen | null, two: Chosen | null) => JSON.stringify(one) === JSON.stringify(two)

export interface Things {
  tarots: TarotInfo[]
  spare: PerkInfo[]
  options: OfferInfo[]
}
/** How a card to choose is called here. */
export const asChosen = ({ tarot, perk }: OfferInfo): Chosen => (perk ? { perk: perk.key } : { offer: tarot.id })
/** The card itself, wherever it is. */
export function thingAt(at: Chosen | null, { tarots, spare, options }: Things): OfferInfo | null {
  if (!at) return null
  if ('offer' in at) return options.find(({ tarot }) => tarot?.id === at.offer) ?? null
  if ('perk' in at) {
    const perk = [...spare, ...options.flatMap((offer) => offer.perk ?? [])].find(({ key }) => key === at.perk)
    return perk ? { perk } : null
  }
  const tarot = tarots.find(({ id }) => id === at.tarot)
  if (!tarot) return null
  if (!('slot' in at)) return { tarot }
  const perk = tarot.slots[at.slot]?.perk
  return perk ? { perk } : null
}
/** Is there a slot that this perk could go into right now without destroying another? */
export const fitsEmpty = (perk: PerkInfo, tarots: TarotInfo[]) => tarots.some(({ id, slots }) => slots.some((slot, i) => !slot.perk && fitsIn(perk, id, i)))
