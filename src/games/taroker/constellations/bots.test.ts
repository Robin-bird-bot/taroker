import { expect, it } from 'vitest'
import { BY_TIER, constellation, type ConstellationId } from '.'
import { chooseMove, tidyUp } from '../bots'
import { taroker } from '../rules'
import { stepPoints } from '../scoring'
import type { TarokerState } from '../state'
import { altarStart, missing, wholeRound } from '../testing'

/* Bots play whole rounds under each Constellation, with their Rituals. After every move, everything is counted. */

const ROUNDS = 6
const check = (state: TarokerState, sky: ConstellationId) => {
  const wrong = missing(state)
  if (wrong) throw new Error(wrong)
  for (const { played } of taroker.viewFor(state, 0).players) {
    for (const { total, steps, faceDown } of played) {
      if (faceDown) continue
      if (steps.reduce((sum, step) => sum + stepPoints(step), 0) !== total) throw new Error(`a hand of ${total} does not add up`)
      if (total < 0 && !constellation(sky).below) throw new Error('a hand below 0')
    }
  }
}

// About how the rounds go, not how fast: a busy computer needs longer than the usual five seconds.
it.each(Object.values(BY_TIER).flat())('%s', { timeout: 30_000 }, (sky) => {
  for (let seed = 1; seed <= ROUNDS; seed++) {
    const seats = 2 + (seed % 3)
    const state = wholeRound(altarStart(seats, seed * 7919, sky), (now, seat) => chooseMove(taroker.viewFor(now, seat)), (now) => {
      check(now, sky)
      return tidyUp(now, now.players.map((_, seat) => seat))
    })
    expect(state.phase).not.toBe('playing')
    expect(state.constellation === sky || state.players.some(({ usedRituals }) => usedRituals.includes(69))).toBe(true)
  }
})
