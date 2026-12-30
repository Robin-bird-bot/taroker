import { describe, expect, it } from 'vitest'
import { playBotGame } from './bots'
import { logFor, type LogEntry } from './log'
import { alone } from './numbers'
import { warot } from './rules'
import { WATCHER, type WarotState } from './state'
import { fullStart, otherwise, shows } from './wholeGames'

/*
 * Somebody who only looks on may still meet these two later, and often sits in the same room. So they are only ever sent
 * what lies open to both players. That is taken at its word here: whatever is in the view of a watcher has to be in the
 * view of the one player and in the view of the other, at the same place.
 */

/** Everything in `small` that is not in `big`, as paths. Nothing, `false` and "something unseen" say nothing. */
export function more(small: unknown, big: unknown, path = ''): string[] {
  if (small === null || small === undefined || small === false) return []
  if (typeof small !== 'object') return small === big ? [] : [`${path}: ${String(small)}`]
  if (JSON.stringify(small) === '{"by":"unseen"}' || JSON.stringify(small) === '[]') return []
  if (typeof big !== 'object' || big === null) return [`${path}: ${JSON.stringify(small).slice(0, 80)}`]
  // `again`: a card lived and turned back over. Its owner still sees it, and so is not told that.
  return Object.entries(small).flatMap(([key, value]) => (key === 'again' ? [] : more(value, (big as Record<string, unknown>)[key], `${path}.${key}`)))
}

/** What a watcher of this game is told that one of the two players is not. */
export function leaksOf(state: WarotState): string[] {
  const { you: _, watching: __, log, ...view } = warot.watch(state)
  // Both saw the cards of a fight, also whoever has clicked them away already.
  const { pending } = state
  const look = pending?.type === 'look' && pending.why === 'fight' ? pending : null
  const found = [0, 1].flatMap((seat) => {
    const theirs = warot.viewFor(look ? { ...state, pending: { ...look, seats: [0, 1] } } : state, seat)
    // Of somebody's choice only that they have one: `on` says the same for everybody then.
    const isAsked = pending?.type === 'choice' && view.pending?.type === 'choice' && view.pending.what === null
    // Somebody who is choosing already sees what they chose. Everybody else, how it was before.
    const players = theirs.players.map((player, i) => (state.phase === 'between' && state.before ? { ...player, ...state.before[i] } : player))
    return more(view, { ...theirs, players, pending: theirs.pending && { ...theirs.pending, ...(look && { seats: look.seats }), ...(isAsked && { on: 'mine' }) } }, `to ${seat}`)
  })
  // The log line by line, because everyone has other lines left out of it.
  if (state.phase !== 'between') return JSON.stringify(log) === JSON.stringify(state.log.flatMap((entry) => logFor(entry, WATCHER) ?? [])) ? found : [...found, 'the log is another one']
  const latest = log.slice(log.findLastIndex(({ type }) => type === 'roundEnd') + 1)
  return [...found, ...latest.flatMap(({ type }) => (['took', 'attached', 'deleted'].includes(type) ? [`log: ${type}`] : []))]
}
/** One line of the log, as above. */
export function lineLeaks(entry: LogEntry): string[] {
  const told = logFor(entry, WATCHER)
  return [0, 1].flatMap((seat) => {
    const theirs = logFor(entry, seat)
    const found = more(told, theirs, `${entry.type} to ${seat}`)
    // Once a card of a fight is forgotten, the other one's numbers are told without it. Whoever still knows it can see those as well.
    const without = theirs?.type === 'fight' ? { ...theirs, sides: theirs.sides.map((side) => ({ ...side, numbers: side.numbers && alone(side.numbers) })) } : theirs
    return found.length > 0 && theirs?.type === 'fight' ? more(told, without, `${entry.type} to ${seat}`) : found
  })
}

describe('somebody who watches a round', () => {
  it('is told nothing that not both players are told, at every step of many games', () => {
    const found = new Set<string>()
    const seen = new Set<string>()
    for (let seed = 1; seed <= 24; seed++) {
      let read = 0
      playBotGame(
        seed * 7919,
        (state) => {
          for (const leak of leaksOf(state)) found.add(leak)
          for (const entry of state.log.slice(read)) for (const leak of lineLeaks(entry)) found.add(leak)
          read = Math.min(state.log.length, read + 1000)
          seen.add(state.phase).add(state.pending?.type === 'look' ? state.pending.why : (state.pending?.type ?? 'nothing'))
        },
        seed % 2 ? fullStart(seed) : undefined,
      )
    }
    expect([...found].slice(0, 12)).toEqual([])
    // All of it was there to look at.
    expect([...seen]).toEqual(expect.arrayContaining(['between', 'placing', 'playing', 'roundEnd', 'gameOver', 'fight', 'joker', 'tie', 'choice', 'shuffle', 'aim']))
  })

  it('is sent the very same thing if every hidden card were another one', () => {
    let looked = 0
    for (let seed = 1; seed <= 24; seed++) {
      playBotGame(
        seed * 104_729,
        (state) => {
          if (shows(state, 0) || shows(state, 1)) return
          looked++
          expect(JSON.stringify(warot.watch(otherwise(otherwise(state, 0), 1)))).toBe(JSON.stringify(warot.watch(state)))
        },
        seed % 2 ? fullStart(seed) : undefined,
      )
    }
    expect(looked).toBeGreaterThan(1000)
  })

  it('never has a hand, a move, something to choose or perks that are not in use', () => {
    playBotGame(5, (state) => {
      const { hand, actions, step, uses, abilities, players, watching } = warot.watch(state)
      expect([hand, actions, step, uses, abilities.flat(), players.flatMap(({ spare }) => spare), watching]).toEqual([[], [], null, [], [], [], true])
      expect(players.map(({ cardsInHand }) => cardsInHand)).toEqual(state.players.map((player) => player.hand.length))
      // A card that lies face down says nothing about itself.
      players.forEach(({ lanes }) => lanes.forEach((held) => held && !held.open && expect([held.card, held.numbers, held.perks]).toEqual([null, null, []])))
    })
  })
})
