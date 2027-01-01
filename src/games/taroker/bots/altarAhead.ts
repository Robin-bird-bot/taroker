import type { Seed } from '../../../engine/random'
import { RITUALS } from '../rituals'
import type { Active, RitualId } from '../state'
import type { TarokerView } from '../view'
import { outlookOf, piles, playOut } from './ahead'
import { worthNow, type Worth } from './altar'

/*
 * What a Ritual would do for the hand somebody really holds. Those that only change what cards and hands are worth, or
 * how many cards they hold, are tried in imagined rounds. What others do cannot be seen that easily, so for those the
 * measured numbers count.
 */

const PLAIN_PARTS = new Set(['card', 'hand', 'reading', 'holds', 'protects', 'enters', 'attaches', 'notOffered'])
const SAMPLE = { hand: 'pair', size: 2 } as const
/** Whether imagined rounds show all that it does. */
export function isPlain(id: RitualId): boolean {
  const effect = RITUALS[id]
  if (!Object.keys(effect).every((part) => PLAIN_PARTS.has(part))) return false
  if (!effect.card && !effect.hand && !effect.reading && !effect.holds && !effect.protects) return false
  // What asks for one hand after another is not seen here.
  const { hand } = effect
  return !hand || (hand({ ...SAMPLE, repeats: true, follows: false }) === hand({ ...SAMPLE, repeats: false, follows: false }) && hand({ ...SAMPLE, repeats: false, follows: true }) === hand({ ...SAMPLE, repeats: false, follows: false }))
}

/** Imagined rounds with these Rituals in play as well. */
function roundWith(view: TarokerView, added: readonly RitualId[], seed: Seed, rounds: number): number {
  const { you, players, handSize, handsPerRound, discardsPerRound } = view
  const more = added.map((id): Active => ({ id }))
  const seen: TarokerView = {
    ...view, handSize: handSize + added.reduce((sum, id) => sum + (RITUALS[id].holds ?? 0), 0),
    players: players.map((player, seat) => (seat === you ? { ...player, active: [...player.active, ...more] } : player)),
  }
  const outlook = outlookOf(seen)
  const cards = view.hand.map((_, i) => i)
  return piles(outlook, rounds, seed).reduce((sum, pile) => sum + playOut(outlook, pile, cards, 0, handsPerRound, discardsPerRound), 0) / rounds
}

/** What each Ritual is worth to this player now, on top of what already lies on the altar. */
export function worthAhead(view: TarokerView, seed: Seed, rounds: number): Worth {
  const there = view.altar.flatMap(({ id, with: partner }) => [id, ...(partner ? [partner] : [])]).filter(isPlain)
  let base: number | undefined
  const known = new Map<RitualId, number>()
  return (id) => {
    if (!isPlain(id)) return worthNow(view, id)
    let value = known.get(id)
    if (value === undefined) {
      base ??= roundWith(view, there, seed, rounds)
      known.set(id, (value = Math.max(0, roundWith(view, [...there, id], seed, rounds) - base)))
    }
    return value
  }
}
