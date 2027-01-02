import { describe, expect, it } from 'vitest'
import type { Brain } from '../engine/brains'
import { ONLINE, play } from '../online/games'
import { asked, newProfile } from './profile'
import { NO_TALLY, tallied, toReport, type Tally } from './tally'
import type { Who } from './played'

const BRAINS: Brain[] = [{ level: 'easy', archetype: 'tactical' }, { level: 'normal', archetype: 'tactical' }, { level: 'easy', archetype: 'tactical' }]
/** A whole game of computer players in which everybody is counted, and looked at after every single change. */
function counted(game: 'taroker' | 'warot', seats: number, seed: number) {
  const rules = ONLINE[game]
  let state = rules.create(Array.from({ length: seats }, (_, i) => `Bot ${i}`), seed, rules.readSettings(null))
  const all = [...Array(seats).keys()]
  const who: Who = (seat) => BRAINS[seat] ?? { level: 'hard', archetype: 'tactical' }
  // Nobody has more than one player of its own, and it comes behind the others.
  let memories = [...all, seats].map((seat) => rules.newMemory(state, seed + seat, who(seat) as Brain))
  let tallies: Tally[] = all.map(() => NO_TALLY)
  const look = () => void (tallies = tallies.map((tally, seat) => tallied(tally, state, seat, who)))
  for (let step = 0; step < 20_000 && !rules.isOver(state); step++) {
    for (const seat of [...all, ...rules.extras(state)]) ({ state, memory: memories[seat] } = rules.notice(state, seat, memories[seat]))
    look()
    const meets = rules.meets(state)?.then
    const next = meets ?? rules.next(state)
    if (next) {
      const result = rules.apply(state, next)
      if (!result.ok) throw new Error(result.reason)
      state = result.state
      look()
      continue
    }
    const seat = rules.waitingFor(state).find((each) => rules.thought(state, each, memories[each], true))
    if (seat === undefined) throw new Error('Nobody does anything')
    const done = play(rules, state, seat, memories[seat], seed + step)
    state = done.state
    memories = memories.with(seat, done.memory)
    look()
    look()
  }
  expect(rules.isOver(state)).toBe(true)
  return tallies
}

describe('a game that is counted while it goes on', () => {
  it.each([['taroker', 3, 5], ['warot', 2, 6], ['warot', 3, 7]] as const)('%s with %i: everybody has their rounds once, and exactly one has won', (game, seats, seed) => {
    const tallies = counted(game, seats, seed)
    expect(tallies.filter(({ end }) => end?.won)).toHaveLength(1)
    for (const [seat, { rounds, keys, end }] of tallies.entries()) {
      expect(new Set(keys).size).toBe(rounds.length)
      expect(rounds.length).toBeGreaterThan(1)
      expect(end?.isTournament).toBe(game === 'warot' && seats > 2 ? true : undefined)
      expect(end?.bots).toEqual(BRAINS.slice(0, seats).filter((_, i) => i !== seat))
      // Who is strongest: a normal one is at each table, and only the Reaper of a tournament is harder.
      if (game === 'taroker') expect(end?.vs).toBe(seat === 1 ? 'easy' : 'normal')
    }
    // In each round, one wins at most of those who were in it together.
    if (seats === 2) for (const [i, round] of tallies[0].rounds.entries()) expect(round.won && tallies[1].rounds[i].won).toBe(false)
    const report = toReport(tallies[0], game, 20_000)!
    const [profile, answer] = asked(newProfile(20_000 * 864e5, 20_000), { do: 'played', played: report }, { now: 20_000 * 864e5, chance: () => 0, from: 'device' })
    expect(answer.tickets!.finish).toBe(game === 'warot' && seats === 2 ? 15 : 10)
    const { bots } = profile.stats[game]
    expect(bots.rounds[0]).toBe(report.rounds.filter(({ won }) => won !== null).length)
    expect(bots.games[0] + bots.games[1]).toBe(1)
  }, 120_000)

  it('only what is new is reported, and nothing when there is nothing', () => {
    const round = { vs: 'easy' as const, won: true, used: {}, did: {}, was: [] }
    const tally: Tally = { rounds: [round, round], keys: ['1', '2'], sent: 1 }
    expect(toReport(tally, 'warot', 5)).toEqual({ game: 'warot', rounds: [round], day: 5 })
    expect(toReport({ ...tally, sent: 2 }, 'warot', 5)).toBeNull()
    const end = { won: true, vs: 'easy' as const, bots: [], was: [] }
    expect(toReport({ ...tally, sent: 2, end }, 'warot', 5)).toEqual({ game: 'warot', rounds: [], day: 5, end })
    // Whoever left before the end keeps the rounds, and it is no finished game.
    expect(toReport({ ...tally, end }, 'warot', 5, true)).toEqual({ game: 'warot', rounds: [round], day: 5 })
  })
})
