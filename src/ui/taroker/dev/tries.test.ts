import { expect, it } from 'vitest'
import { chooseMove } from '../../../games/taroker/bots'
import { RITUAL_IDS } from '../../../games/taroker/rituals'
import { taroker } from '../../../games/taroker/rules'
import { act, missing, start } from '../../../games/taroker/testing'
import type { TarokerState } from '../../../games/taroker/state'
import { CONSTELLATION_IDS } from '../../../games/taroker/constellations'
import { STANDARD } from '../../../games/taroker/settings'
import { atRound, clearRituals, giveRitual, nextUnder, openAltar } from './tries'

const goOn = (state: TarokerState) => {
  for (let i = 0; state.phase !== 'roundEnd'; i++) {
    expect(i).toBeLessThan(300)
    state = act(state, chooseMove(taroker.viewFor(state, taroker.waitingFor(state)[0])))
  }
}
const TENS = Array.from({ length: 9 }, (_, i) => RITUAL_IDS.slice(i * 10, i * 10 + 10))
it.each(TENS)('puts any Ritual into play, and the round goes on from there: %i and the next nine', (...ids) => {
  let state = start(2)
  for (const id of ids) {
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
it('starts the next round under any Constellation', () => {
  const now = start(2)
  for (const id of CONSTELLATION_IDS) {
    const state = nextUnder(now, id)
    expect([state.constellation, state.round, missing(state)]).toEqual([id, now.round + 1, null])
  }
})
it('goes to any round, also back to an earlier one, and the last round ends the game', () => {
  const state = { ...start(2), settings: { ...STANDARD, lastRound: 6 } }
  for (const round of [5, 2, 1, 6]) expect([atRound(state, round).round, missing(atRound(state, round))]).toEqual([round, null])
  let last = atRound(state, 6)
  for (let i = 0; last.phase !== 'gameOver'; i++) {
    expect(i).toBeLessThan(900)
    const [seat] = taroker.waitingFor(last)
    last = act(last, seat === undefined ? { type: 'nextRound' } : chooseMove(taroker.viewFor(last, seat)))
  }
})
