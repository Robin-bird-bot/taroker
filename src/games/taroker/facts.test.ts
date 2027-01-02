import { describe, expect, it } from 'vitest'
import type { RoundFacts } from '../../engine/facts'
import { playBotGame } from './bots'
import { roundFacts } from './facts'
import { RITUAL_IDS } from './rituals'
import type { TarokerState } from './state'
import { burden, hold, myTurn, playNow } from './testing'

/** Whole games, in which every action is counted a second time, without the log. */
function checkGames(seats: number, seeds: number[]) {
  for (const seed of seeds) {
    const all: RoundFacts[][] = Array.from({ length: seats }, () => [])
    const acted = Array.from({ length: seats }, () => ({ plays: 0, discards: 0, tarots: 0, placed: 0 }))
    const wins = Array(seats).fill(0) as number[]
    let before: TarokerState | null = null
    playBotGame(seats, seed, undefined, (state, action) => {
      const isNew = !before || before.round !== state.round || before.tiebreak !== state.tiebreak || (before.phase === 'roundEnd' && state.phase !== 'roundEnd')
      if (isNew) for (const each of acted) Object.assign(each, { plays: 0, discards: 0, tarots: 0, placed: 0 })
      if (action && 'seat' in action) {
        const mine = acted[action.seat]
        if (action.type === 'play') mine.plays++
        if (action.type === 'play') mine.tarots += action.tarots?.length ?? 0
        if (action.type === 'tarot') mine.tarots++
        if (action.type === 'discard') mine.discards++
        if (action.type === 'place') mine.placed++
      }
      const isOver = (now: TarokerState | null) => now?.phase === 'roundEnd' || now?.phase === 'gameOver'
      if (isOver(state) && !isOver(before)) {
        for (let seat = 0; seat < seats; seat++) {
          const facts = roundFacts(state, seat)
          expect(facts !== null).toBe(state.inRound.includes(seat))
          if (!facts) continue
          const { did, was, won, used } = facts
          const hands = Object.entries(did).reduce((sum, [name, times]) => sum + (name.startsWith('hand:') ? times : 0), 0)
          // A Constellation can play hands and Tarots for somebody, and a Ritual can bring another one along.
          const where = `seed ${seed}, round ${facts.key}, seat ${seat}`
          expect(hands, where).toBeGreaterThanOrEqual(acted[seat].plays)
          expect(did.discards ?? 0, where).toBe(acted[seat].discards)
          expect(did.tarots ?? 0, where).toBeGreaterThanOrEqual(acted[seat].tarots)
          expect(did.inTurn ?? 0, where).toBeLessThanOrEqual(hands)
          expect(was.includes('ritual'), where).toBe(!was.includes('noRitual'))
          expect(was.includes('ritual'), where).toBe(used.ritual.length > 0)
          if (acted[seat].placed === 0 && state.players[seat].active.length === 0) expect(did.rituals ?? 0, where).toBe(0)
          expect(won, where).toBe(state.tiebreak > 0 ? null : state.winners.includes(seat))
          if (won) wins[seat]++
          all[seat].push(facts)
        }
      }
      before = state
      return undefined
    })
    for (const rounds of all) expect(new Set(rounds.map(({ key }) => key)).size).toBe(rounds.length)
    const ends = before!.log.flatMap((line) => (line.type === 'roundEnd' ? [line.winners] : []))
    if (!before!.log.some((line) => line.type === 'round' && 'tiebreak' in line)) expect(wins).toEqual(wins.map((_, seat) => ends.filter((each) => each.includes(seat)).length))
  }
}

describe('what a round was like', () => {
  it.each([[2, [11, 12, 13, 14]], [3, [21, 22, 23]], [4, [31, 32]]] as const)('with %i players it agrees with everything they did', (seats, seeds) => checkGames(seats, [...seeds]), 120_000)

  // The tests need a round that has just ended, with everything in it laid out by hand.
  const over = (state: TarokerState, ...winners: number[]): TarokerState => ({ ...state, phase: 'roundEnd', winners })
  it('there is nothing to count while a round goes on, and nothing for somebody who was not in it', () => {
    const state = playNow(hold(myTurn(), 0, 'Qs Qc 9c'), 'Qs Qc')
    expect(roundFacts(state, 0)).toBeNull()
    expect(roundFacts({ ...over(state, 0), inRound: [0, 1] }, 2)).toBeNull()
  })
  it('knows what was played, by its name at that moment, and with which Tarot', () => {
    const state = over(playNow(hold(myTurn(), 0, 'Qs Qc 9c', ['strength']), 'Qs Qc', undefined, ['strength']), 0)
    const facts = roundFacts(state, 0)!
    expect(facts).toMatchObject({ won: true, against: [1, 2], did: { 'hand:pair': 1, tarots: 1, inTurn: 1 }, used: { tarot: ['strength'], hand: ['pair'] }, best: { hand: 'pair', tarot: 'strength' } })
    expect(facts.did.points).toBe(facts.did.hand)
    expect(facts.was).toEqual(['first', 'noRitual'])
    // The others have done nothing.
    expect(roundFacts(state, 1)).toMatchObject({ won: false, did: {}, used: { tarot: [], hand: [] }, was: ['noRitual'] })
    expect(roundFacts(state, 2)!.was).toEqual(['last', 'noRitual'])
  })
  it('knows a Burden that somebody has', () => {
    const state = over(burden(myTurn(), 0, { id: 'fiery', stacks: 1 }), 0)
    expect(roundFacts(state, 0)!.was).toContain('burden')
    expect(roundFacts(state, 1)!.was).not.toContain('burden')
    // Also which one it is, however often they have it.
    const more = over(burden(burden(myTurn(), 0, { id: 'fiery', stacks: 3 }), 1, { id: 'hexed', stacks: 1 }), 0)
    expect([0, 1].map((seat) => Object.entries(roundFacts(more, seat)!.did).filter(([name]) => name.startsWith('burden:')))).toEqual([[['burden:fiery', 1]], [['burden:hexed', 1]]])
  })
  it('says so where there are no Rituals to use', () => {
    const state = over(myTurn(), 0)
    const off = { ...state, settings: { ...state.settings, rituals: false } }
    expect(roundFacts(state, 0)!.was).not.toContain('ritualsOff')
    expect(roundFacts(off, 0)!.was).toEqual(expect.arrayContaining(['noRitual', 'ritualsOff']))
    expect(roundFacts({ ...state, settings: { ...state.settings, ritualsOff: RITUAL_IDS } }, 0)!.was).toContain('ritualsOff')
  })
  it('an extra hand that settles a tie is no round', () => {
    expect(roundFacts({ ...over(myTurn(), 0), tiebreak: 1 }, 0)!.won).toBeNull()
  })
})
