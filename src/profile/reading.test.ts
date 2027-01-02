import { describe, expect, it } from 'vitest'
import type { PlayedRound } from './played'
import { hitsOf, lanesOf, rateOf, roundsOf, rowsOf, standsOut, whenOf } from './reading'
import { newStats, withPlayed } from './stats'

const rounds = (times: number, won: number, tarot: string, more: Partial<PlayedRound> = {}): PlayedRound[] =>
  Array.from({ length: times }, (_, i) => ({ vs: 'easy', won: i < won, used: { tarot: [tarot] }, did: {}, was: [], ...more }))
const statsOf = (...all: PlayedRound[][]) => withPlayed(newStats(), { rounds: all.flat() })
const idsOf = (rows: { id: string }[]) => rows.map(({ id }) => id)

describe('reading the stats', () => {
  it('9 of 10 does not beat 60 of 80, and under ten uses comes last', () => {
    const stats = statsOf(rounds(80, 60, 'sun'), rounds(10, 9, 'moon'), rounds(4, 4, 'star'), rounds(60, 10, 'fool'))
    expect(idsOf(rowsOf(stats, ['tarot'], 'all', 'used'))).toEqual(['sun', 'fool', 'moon', 'star'])
    expect(idsOf(rowsOf(stats, ['tarot'], 'all', 'best'))).toEqual(['sun', 'moon', 'fool', 'star'])
    expect(rowsOf(stats, ['tarot'], 'all', 'used')[3]).toEqual({ kind: 'tarot', id: 'star', used: 4, rate: 1, isFew: true })
  })
  it('people and bots are kept apart, and together they are all', () => {
    const stats = statsOf(rounds(3, 1, 'sun', { vs: 'people', was: ['first'] }), rounds(5, 4, 'sun', { was: ['first'] }))
    expect([roundsOf(stats, 'people'), roundsOf(stats, 'bots'), roundsOf(stats)]).toEqual([[3, 1], [5, 4], [8, 5]])
    expect(rowsOf(stats, ['tarot'], 'people', 'used')[0]).toMatchObject({ used: 3, rate: 1 / 3 })
    expect(whenOf(stats, 'first')).toEqual([8, 5])
    expect([rateOf([0, 0]), whenOf(stats, 'last')]).toEqual([0, [0, 0]])
  })
  it('hands are counted as often as they were played', () => {
    const stats = statsOf(rounds(2, 1, 'sun', { used: { hand: ['pair'] }, did: { 'hand:pair': 3 } }))
    expect(rowsOf(stats, ['hand'], 'all', 'used')[0]).toMatchObject({ id: 'pair', used: 6, rate: 0.5 })
  })
  it('the lanes, by which card of the round it was', () => {
    const stats = statsOf(rounds(4, 1, 'sun', { lanes: [[1, 0, 1], [1, 2, 1], [1, 3, 0]], did: { 'hit:2': 1 } }))
    expect(lanesOf(stats, 1, 0, 'all')).toEqual([[4, 1], [8, 2], [0, 0]])
    expect(lanesOf(stats, 1, 1, 'all')).toEqual([[0, 0], [4, 1], [0, 0]])
    expect(lanesOf(stats, 1, 1, 'people')).toEqual([[0, 0], [0, 0], [0, 0]])
    expect(hitsOf(stats, 'all')).toEqual([0, 0, 4])
  })
  it('only what was used in 20 rounds stands out', () => {
    const few = statsOf(rounds(19, 19, 'sun'), rounds(19, 0, 'moon'))
    expect(standsOut(few, ['tarot'], 14)).toEqual({})
    const many = statsOf(rounds(20, 15, 'sun'), rounds(20, 5, 'moon'), rounds(5, 5, 'star'))
    expect(standsOut(many, ['tarot'], 14)).toMatchObject({ best: { id: 'sun' }, worst: { id: 'moon' } })
    // With only one of them it is either the one or the other, and never both.
    expect(standsOut(statsOf(rounds(20, 15, 'sun'), rounds(5, 0, 'moon')), ['tarot'], 0)).toMatchObject({ best: { id: 'sun' } })
    expect(standsOut(statsOf(rounds(20, 15, 'sun'), rounds(5, 0, 'moon')), ['tarot'], 0).worst).toBeUndefined()
  })
  it('a habit is a card that goes to one lane more than half of the time', () => {
    const habit = statsOf(rounds(16, 8, 'sun', { lanes: [[1, 0, 1]] }), rounds(9, 4, 'sun', { lanes: [[1, 0, 2]] }), rounds(30, 4, 'sun', { lanes: [[2, 0, 0], [2, 1, 1]] }))
    expect(standsOut(habit, [], 14).habit).toEqual({ rank: 1, lane: 1, share: 0.64 })
  })
})
