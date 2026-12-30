import { describe, expect, it } from 'vitest'
import { createGame, warot } from '../../games/warot/rules'
import { act, attack, seen, table } from '../../games/warot/testing'
import { sitDown } from '../table/people'
import { halfShape } from './duelSky'
import { meetingOf } from './meeting'

const people = [{ name: 'Robin', character: 1, color: 1 }, { name: '', character: 9, color: 0 }].map((person) => ({ ...person, away: null, inCardColors: false }))

describe('the head to head', () => {
  it('before a game counts from nothing to 30, with you first on both devices', () => {
    const state = createGame(['One', 'Two'], 1)
    for (const you of [0, 1]) {
      sitDown(people, you)
      const { isFirst, names, from, to, was, now, people: both } = meetingOf(warot.viewFor(state, you))
      expect([isFirst, from, to, was, now]).toEqual([true, [0, 0], [30, 30], [0, 0], [0, 0]])
      expect(names).toEqual(you ? ['Hermit', 'Robin'] : ['Robin', 'Hermit'])
      expect(both.map(({ color }) => color)).toEqual(you ? [0, 1] : [1, 0])
    }
  })
  it('after a round shows the cards from before and after it, and one more round for the winner', () => {
    const start = { ...table({ lanes: ['KS', '4P'], hand: ['5S'], deck: ['6S'] }, { lanes: ['9C'], hand: ['8C', '7C'], deck: ['3W'] }), had: [6, 7], wins: [1, 2] }
    const state = seen(act(start, attack(0, 0)))
    expect(meetingOf(warot.viewFor(state, 0))).toMatchObject({ isFirst: false, from: [6, 7], to: [4, 1], was: [1, 2], now: [2, 2] })
    expect(meetingOf(warot.viewFor(state, 1))).toMatchObject({ from: [7, 6], to: [1, 4], was: [2, 1], now: [2, 2] })
  })
  it('after a round nobody wins has no point for anybody', () => {
    const state = seen(act(table({ lanes: ['7S'] }, { lanes: ['7P'] }), attack(0, 0), { type: 'tie', seat: 0, choice: 'die' }))
    const { was, now } = meetingOf(warot.viewFor(state, 0))
    expect(now).toEqual(was)
  })
  it('has the right half on the right, and the other player above on an upright phone', () => {
    expect([halfShape(false, false), halfShape(false, true)]).toEqual(['polygon(58.50% 0.00%, 41.50% 100.00%, 0 100%, 0 0)', 'polygon(58.50% 0.00%, 41.50% 100.00%, 100% 100%, 100% 0)'])
    expect([halfShape(true, false), halfShape(true, true)]).toEqual(['polygon(0.00% 56.00%, 100.00% 44.00%, 100% 100%, 0 100%)', 'polygon(0.00% 56.00%, 100.00% 44.00%, 100% 0, 0 0)'])
  })
})
