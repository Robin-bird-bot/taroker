import type { CastAt, Target } from '../../games/warot/spells'
import type { Mana } from '../../games/warot/state'
import type { SeenTome } from '../../games/warot/view'

/*
 * Using a spell, one choice after another: a card, sometimes a second one, cards of your own, or how much mana. Nothing here
 * knows any spell. What can be chosen comes out of the ways the rules give to use it.
 */

/** A tome that is open, and what you have chosen for it so far. */
export interface Casting {
  tome: string
  at: Target[]
  cards: string[]
  /** Past looking at it: it has its first target, or needs none. */
  isOn: boolean
  /** It is being dragged, so it does not lie open beside the table. */
  isHeld: boolean
}
export const openTome = (tome: string, isHeld = false): Casting => ({ tome, at: [], cards: [], isOn: false, isHeld })

/** `at`: everything it is aimed at so far, including a last target that there was nothing to ask about. */
export type Ask = { at: Target[] } & (
  /** It lies open. `isFree`: it can be used without a target. */
  | { what: 'open'; targets: Target[]; isFree: boolean }
  | { what: 'target'; targets: Target[] }
  /** One of your cards, or any number of them. */
  | { what: 'card' | 'many'; cards: string[] }
  | { what: 'mana'; amounts: Mana[] }
  | { what: 'nothing'; cast: CastAt }
)

const sumOf = ({ red, blue, white }: Mana) => red + blue + white
const isSame = (a: Target, b: Target) => a.seat === b.seat && a.lane === b.lane

/** What comes next, or how to use it once everything is chosen. Null if it cannot be used that way. */
export function askFor({ casts, takesMany }: Pick<SeenTome, 'casts' | 'takesMany'>, { at, isOn }: Pick<Casting, 'at' | 'isOn'>): Ask | null {
  const fitting = casts.filter((cast) => at.every((target, i) => cast.at?.[i] && isSame(cast.at[i], target)))
  const ready = fitting.filter((cast) => (cast.at?.length ?? 0) === at.length)
  const targets: Target[] = []
  for (const cast of fitting) {
    const next = cast.at?.[at.length]
    if (next && !targets.some((one) => isSame(one, next))) targets.push(next)
  }
  if (!isOn) return { what: 'open', at, targets, isFree: ready.length > 0 }
  if (ready.length === 0) {
    // With only one card left to hit there is nothing to ask.
    if (targets.length === 1) return askFor({ casts, takesMany }, { at: [...at, targets[0]], isOn })
    return targets.length > 0 ? { what: 'target', at, targets } : null
  }
  const cards = [...new Set(ready.flatMap((cast) => cast.cards ?? []))]
  if (cards.length > 0) return { what: takesMany ? 'many' : 'card', at, cards }
  // Of the same amount it takes the one with the least white, which can do everything.
  const amounts = ready.flatMap(({ mana }) => (mana ? [mana] : [])).sort((a, b) => sumOf(a) - sumOf(b) || a.white - b.white)
  const each = amounts.filter((mana, i) => i === 0 || sumOf(mana) !== sumOf(amounts[i - 1]))
  return each.length > 1 ? { what: 'mana', at, amounts: each } : { what: 'nothing', at, cast: ready[0] }
}
