import { describe, expect, it } from 'vitest'
import { bestMoves, chooseMove, newMemory } from './bots'
import { warot, type WarotAction } from './rules'
import type { Marks } from './cards'
import type { WarotState } from './state'
import { act, table } from './testing'

/* Positions from docs/bots/WAROT-GUIDE.md: what a computer player has to understand about Warot. */

const SEEN: Marks = { glowing: true }
const DECK = ['3C', '4S', '5C', '9C', '8W', '10P', 'QS', '6C', '7W', 'JC']
/** What this one does in the same position with twelve different guesses of what is hidden. */
const moves = (state: WarotState, level = 'hard'): WarotAction[] =>
  Array.from({ length: 12 }, (_, i) => chooseMove(warot.viewFor(state, 0), { ...newMemory(i * 97 + 1, { level, archetype: 'tactical' }), read: state.log.length }).action)
const count = (list: WarotAction[], is: (action: WarotAction) => boolean) => list.filter(is).length

describe('what the guide to Warot says', () => {
  it('a lost round: no more cards are drawn', () => {
    const state = table({ lanes: ['3C', null, null], deck: DECK }, { lanes: ['KC', 'QC', '9C'], marks: [SEEN, SEEN, SEEN], hand: ['9S', '8S', '10S'] })
    expect(count(moves(state), ({ type }) => type === 'draw')).toBe(0)
  })
  it('a round that is as good as won is finished, and nothing else is put at risk', () => {
    const state = table({ lanes: ['KC', '9S'], hand: ['QC', '8C', '7S'], deck: DECK }, { lanes: ['5W'], marks: [SEEN], deck: DECK })
    expect(count(moves(state), ({ type }) => type === 'attack')).toBeGreaterThan(10)
  })
  it('a card it has seen and would lose to is left alone', () => {
    const state = table({ lanes: ['7C', '8S'], hand: ['6S'], deck: DECK }, { lanes: ['KS', '5W'], marks: [SEEN, {}], deck: DECK })
    for (const level of ['easy', 'normal', 'hard']) expect(count(moves(state, level), (action) => action.type === 'attack' && action.target === 0)).toBe(0)
  })
  it('the strong card is not always in the same lane. Only a beginner has a habit there', () => {
    const start: WarotState = { ...table({ hand: ['KS', '3S', '9S', '5C', '6C'], lanes: [null, null, null], deck: DECK }, { lanes: [null, null, null], hand: ['8C', '4W', '9C', 'QC', '10S'], deck: DECK }), phase: 'placing', opening: [3, 3] }
    const places = new Set(Array.from({ length: 30 }, (_, i) => {
      let [state, memory] = [start, newMemory(i * 97 + 1, { level: 'hard', archetype: 'tactical' })]
      for (let put = 0; put < 3; put++) {
        const chosen = chooseMove(warot.viewFor(state, 0), memory)
        memory = chosen.memory
        state = act(state, chosen.action)
      }
      return state.players[0].lanes.findIndex((held) => held && 'rank' in held.card && held.card.rank === 'K')
    }))
    expect(places.size).toBe(3)
  })
  it('the five best moves come with what they are worth, the best one first', () => {
    const state = table({ lanes: ['KC', '9S'], hand: ['QC'], deck: DECK }, { lanes: ['5W', '6W'], deck: DECK })
    const best = bestMoves(warot.viewFor(state, 0), newMemory(5, { level: 'hard', archetype: 'tactical' }))
    expect(best.length).toBeGreaterThan(2)
    expect(best.map(({ worth }) => worth)).toEqual(best.map(({ worth }) => worth).sort((a, b) => b - a))
  })
})
