import { isJoker } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { isHidden, mark } from './cards'
import { pickOne } from './goods'
import { numbers, perkWith, watchesAll } from './numbers'
import { PERKS } from './perks'
import { filled, other, withLane, type Lane, type Perk, type Player, type WarotState } from './state'

/*
 * Hunter and Doomsayer: a card in play that shows its owner cards of the other player. Which ones is kept on the card
 * itself, by their keys, so it is over when that card leaves. Hunter stays with what it has found until that is gone, or until
 * a card with less defense comes into play (Wyatt, 1 January 2027). Nobody else is told. A card that is Hidden, by the Moon or by
 * tall grass, is never shown, and neither is one that smoke hangs over.
 */

const isSmoky = ({ smoke, ground }: Pick<Player, 'smoke' | 'ground'>) => smoke === true || ground === 'smoky'

/** Lets these cards look, whenever something has changed. */
export function lookOut(state: WarotState): WarotState {
  if (state.phase !== 'playing' || !state.players.some(watchesAll)) return state
  let next = state
  for (const seat of [0, 1]) {
    if (!watchesAll(state.players[seat])) continue
    const them = other(seat)
    const rivals = (isSmoky(next.players[them]) ? [] : filled(next.players[them])).flatMap((lane) => {
      const held = next.players[them].lanes[lane]!
      const now = isHidden(held) || isJoker(held.card) ? null : numbers(next.players, them, held, lane)
      return now ? [{ key: held.key, attack: now.attack, defense: now.defense }] : []
    })
    const there = filled(next.players[them]).map((lane) => next.players[them].lanes[lane]!.key)
    for (const lane of filled(next.players[seat])) {
      const held = next.players[seat].lanes[lane]!
      const perk = perkWith(next.players[seat], held, 'watches')
      if (!perk) continue
      const before = held.marks?.sees ?? []
      let sees = before.filter((key) => rivals.some((one) => one.key === key))
      const watches = PERKS[perk.id].watches!
      if (watches === 'weakest') {
        const met = held.marks?.met ?? []
        const found = rivals.find(({ key }) => key === sees[0])
        // Only a card that has just come can take its eyes off the one it has found. Numbers that change cannot.
        const those = found ? rivals.filter(({ key, defense }) => !met.includes(key) && defense < found.defense) : rivals
        if (those.length > 0) {
          const least = Math.min(...those.map(({ defense }) => defense))
          const [weakest, seed] = pickOne(those.filter(({ defense }) => defense === least), next.seed)
          sees = [weakest.key]
          next = { ...next, seed }
        }
        if (met.join() !== there.join()) next = withLane(next, seat, lane, mark(held, { met: there, sees: sees.length > 0 ? sees : undefined }))
      } else sees = [...sees, ...rivals.filter(({ key, attack }) => attack >= watches && !sees.includes(key)).map(({ key }) => key)]
      if (sees.join() !== before.join()) next = withLane(next, seat, lane, mark(next.players[seat].lanes[lane]!, { sees: sees.length > 0 ? sees : undefined }))
    }
  }
  return next
}

/** The perk that shows this player a card of the other one in that lane, if one does. */
export function shownBy({ players }: Pick<WarotState, 'players'>, you: Seat, lane: Lane): Perk | null {
  const me = players[you]
  const held = players[other(you)]?.lanes[lane]
  if (!me || !held || isHidden(held) || !watchesAll(me) || isSmoky(players[other(you)])) return null
  for (const mine of me.lanes) {
    const perk = mine?.marks?.sees?.includes(held.key) ? perkWith(me, mine, 'watches') : null
    if (perk) return perk
  }
  return null
}
