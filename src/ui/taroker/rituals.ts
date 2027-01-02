import type { RitualText } from '../../data'
import type { Suit } from '../../engine/cards'
import { wrapsOf } from '../../games/taroker/rituals'
import type { Active, RitualId } from '../../games/taroker/state'
import { ritualKey } from './spots'
import { ritualCard } from './words'

/** A Ritual in play, as the table shows it: one square card. */
export interface RitualInPlay {
  id: string
  ritual: RitualText
  /** Small in its corner: what is attached to it, what it copies or what is wrapped around it. */
  small: RitualText | null
  /** What was picked for it, or for what is attached to it. */
  ranks: string[]
  suits: Suit[]
  /** Everything that is at work in it, for the full card. */
  parts: RitualText[]
}

export function inPlay(seat: number, active: Active): RitualInPlay {
  const { id, with: attached, copies } = active
  const small = attached?.id ?? copies ?? wrapsOf(active)[0] ?? null
  return {
    id: ritualKey(seat, id),
    ritual: ritualCard(id),
    small: small === null ? null : ritualCard(small),
    ranks: active.ranks ?? attached?.ranks ?? [],
    suits: active.suits ?? [],
    parts: [id, attached?.id, copies, attached?.copies, ...wrapsOf(active)].flatMap((part) => (part ? [ritualCard(part)] : [])),
  }
}
/** Whether this square card is where a Ritual is at work. */
export const holds = ({ id, with: attached, copies }: Active, ritual: RitualId) => id === ritual || copies === ritual || attached?.id === ritual || attached?.copies === ritual
