import { LINEN_WRAPS } from './rituals'
import type { Active, Placed, Player, RitualId } from './state'

/* What lies on an altar, and what it is once it comes into play. */

/** Every Ritual that lies on the altar, with what is attached to it and what found it. */
export const onAltar = (altar: readonly Placed[]): RitualId[] =>
  altar.flatMap(({ id, with: attached, via, wrapped }) => [id, ...(attached ? [attached] : []), ...(via ? [via] : []), ...(wrapped ? [LINEN_WRAPS] : [])])

export const activeFrom = ({ id, with: partner, wrapped }: Placed): Active => ({ id, ...(partner && { with: { id: partner } }), ...(wrapped && { wrapped }) })

/** A player with everything on their altar in play. None of it has started yet. */
export function withAltarInPlay({ active, rituals, usedRituals, ritualDeck }: Player, altar: readonly Placed[]) {
  const used = onAltar(altar)
  return {
    active: [...active, ...altar.map((placed) => ({ ...activeFrom(placed), waits: true as const }))],
    rituals: rituals.filter((id) => !used.includes(id)),
    ritualDeck: ritualDeck.filter((id) => !used.includes(id)),
    // What only finds another one is used up at once.
    usedRituals: [...usedRituals.filter((id) => !used.includes(id)), ...altar.flatMap(({ via }) => via ?? [])],
  }
}
