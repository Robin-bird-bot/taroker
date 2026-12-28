import { expect, it } from 'vitest'
import { chooseMove } from '../../../games/taroker/bots'
import { RITUAL_IDS } from '../../../games/taroker/rituals'
import { taroker } from '../../../games/taroker/rules'
import { act, missing, start } from '../../../games/taroker/testing'
import type { TarokerState } from '../../../games/taroker/state'
import { clearRituals, giveRitual, openAltar } from './tries'

const goOn = (state: TarokerState) => {
  for (let i = 0; state.phase !== 'roundEnd'; i++) {
    expect(i).toBeLessThan(300)
    state = act(state, chooseMove(taroker.viewFor(state, taroker.waitingFor(state)[0])))
  }
}
it('puts any Ritual into play, and the round goes on from there', () => {
  let state = start(3)
  for (const id of RITUAL_IDS) {
    const next = giveRitual(state, id)
    expect(next.log.length).toBeGreaterThan(state.log.length)
    expect(next.players[0].active.length).toBeLessThanOrEqual(3)
    expect([id, missing(next)]).toEqual([id, null])
    goOn(next)
    state = next.pending ? state : next
  }
  expect(missing(clearRituals(state))).toBeNull()
  expect(clearRituals(state).players.flatMap(({ active }) => active)).toEqual([])
})
it('opens the altar for you first, with something to choose from', () => {
  const state = openAltar(start(3))
  expect([state.phase, state.turn, state.players[0].rituals.length]).toEqual(['rituals', 0, 5])
  expect(missing(state)).toBeNull()
})
