import { describe, expect, it } from 'vitest'
import { taroker } from '../rules'
import { withPlayer, type RitualId, type TarokerState } from '../state'
import { act, altarWith, choose, missing, newRound, playRituals, throughAltar, withRituals } from '../testing'
import { typeOf } from '.'

const ME = 0
const mine = (state: TarokerState) => state.players[ME]
/** These lie among your used Rituals. */
const used = (state: TarokerState, ...ids: RitualId[]) =>
  withPlayer(state, ME, ({ ritualDeck }) => ({ usedRituals: ids, ritualDeck: ritualDeck.filter((id) => !ids.includes(id)) }))

describe('71 Linen Wraps', () => {
  it('is used up after one more round, and the Relic a round later', () => {
    let state = newRound(withRituals([[71, 68]]))
    expect([mine(state).usedRituals.includes(71), mine(state).usedRituals.includes(68), mine(state).hand.length]).toEqual([true, false, 9])
    state = newRound(throughAltar(state))
    expect([mine(state).usedRituals.includes(68), mine(state).hand.length]).toEqual([true, 7])
  })
  it('lets the Relic be thrown away early, like a Sigil', () => {
    const state = act(newRound(withRituals([[71, 68]])), { type: 'throwAway', seat: ME, ritual: 68 })
    expect([mine(state).active, missing(state)]).toEqual([[], null])
  })
})

describe('72 Relic Shovel and 73 Relic Map', () => {
  it('72 plays a Relic or Tome you have used before, which starts to work like any other', () => {
    const asked = playRituals(used(altarWith([72]), 79), [72, 79])
    expect(asked.pending).toMatchObject({ ritual: 79, of: 'ranks' })
    const state = throughAltar(choose(asked, '2', '3', '4', '5'))
    expect([mine(state).active[0].id, mine(state).usedRituals, missing(state)]).toEqual([79, [72], null])
    expect(state.log.find((entry) => entry.type === 'ritual')).toMatchObject({ ritual: 79, did: 'placed', via: 72 })
  })
  it('73 takes one from your deck, which is shuffled again', () => {
    const before = altarWith([73])
    const state = playRituals(before, [73, 68])
    expect([mine(state).active, mine(state).hand.length, missing(state)]).toEqual([[{ id: 68 }], 9, null])
    const left = mine(before).ritualDeck.filter((id) => id !== 68)
    expect([...mine(state).ritualDeck].sort()).toEqual([...left].sort())
    expect(mine(state).ritualDeck).not.toEqual(left)
  })
  it('only sees Relics and Tomes', () => {
    const seen = taroker.viewFor(altarWith([73]), ME)
    const types = new Set(seen.ritualDeck.filter((id) => taroker.applyAction(altarWith([73]), { type: 'place', seat: ME, ritual: 73, partner: id }).ok).map(typeOf))
    expect([...types].sort()).toEqual(['relic', 'tome'])
  })
  it('can find a Relic that is then wrapped in Linen', () => {
    let state = playRituals(altarWith([73, 71]), [73, 68], [71, 68])
    expect(mine(state).active).toEqual([{ id: 68, wrapped: true }])
    state = newRound(throughAltar(state))
    expect([mine(state).active, missing(state)]).toEqual([[{ id: 68 }], null])
  })
})
