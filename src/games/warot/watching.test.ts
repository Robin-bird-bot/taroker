import { describe, expect, it } from 'vitest'
import { WATCHER } from '../../engine/turns'
import { playBotGame } from './bots'
import { logFor, type LogEntry } from './log'
import { alone } from './numbers'
import { warot } from './rules'
import type { WarotState } from './state'
import { reaperSeat, roundId, tournament, type TournamentState, type TournamentView } from './tournament'
import { playBotTournament } from './tournamentBots'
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
  }, 60_000)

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
  }, 60_000)

  it('never has a hand, a move, something to choose or perks that are not in use', () => {
    playBotGame(5, (state) => {
      const { hand, actions, step, uses, abilities, players, watching } = warot.watch(state)
      expect([hand, actions, step, uses, abilities.flat(), players.flatMap(({ spare }) => spare), watching]).toEqual([[], [], null, [], [], [], true])
      expect(players.map(({ cardsInHand }) => cardsInHand)).toEqual(state.players.map((player) => player.hand.length))
      // A card that lies face down says nothing about itself.
      players.forEach(({ lanes }) => lanes.forEach((held) => held && !held.open && expect([held.card, held.numbers, held.perks]).toEqual([null, null, []])))
    })
  }, 60_000)
})

describe('looking into a round of a tournament', () => {
  /** The game as those two see it now: while they look at how their round ended, that. */
  const gameOf = ({ duels }: TournamentState, at: number) => duels[at].end?.game ?? duels[at].game
  /** What of a view is not about a round: the board, and what is asked of you. */
  const board = ({ you: _, duel: __, log: ___, seats: ____, stage: _____, ready: ______, options: _______, ...rest }: TournamentView) => rest

  it('shows what a watcher of that round is told, and nothing else, to whoever waits or has no seat', () => {
    const found = new Set<string>()
    let looks = 0
    for (let seed = 1; seed <= 12; seed++) {
      playBotTournament(3 + (seed % 2), seed * 31_337, (state) => {
        const { round, duels, entrants, phase } = state
        const own = entrants.map((_, seat) => tournament.viewFor(state, seat))
        // Without looking into a round there is only the board, and it is what everybody has.
        const outside = tournament.viewFor(state, WATCHER)
        expect([outside.duel, outside.log, outside.seats, outside.options, outside.ready]).toEqual([null, [], null, null, null])
        own.forEach((view, seat) => {
          const rows = board(outside).rows.map((row, i) => (i === seat ? view.rows[i] : row))
          for (const leak of more({ ...board(outside), rows }, board(view), `board to ${seat}`)) found.add(leak)
        })
        duels.forEach(({ seats }, at) => {
          const id = roundId(round, at)
          const told = warot.watch(gameOf(state, at))
          for (const leak of leaksOf(gameOf(state, at))) found.add(leak)
          for (const you of [WATCHER, ...entrants.keys()]) {
            const view = tournament.viewFor(state, you, id)
            const mayLook = you === WATCHER || (own[you].stage === 'waiting' && !seats.includes(you)) || (phase === 'over' && !seats.includes(you) && !own[you].duel)
            if (!mayLook) {
              // Whoever plays, chooses or stands head to head sees their own round, whatever they ask for.
              if (JSON.stringify(view) !== JSON.stringify(own[you])) found.add(`${own[you].stage} ${you} sees more`)
              continue
            }
            looks++
            const { duel, log, ...rest } = view
            const { duel: _, log: __, ...without } = you === WATCHER ? outside : own[you]
            if (JSON.stringify({ ...duel, log }) !== JSON.stringify(told)) found.add('another view of the round')
            if (JSON.stringify(rest) !== JSON.stringify({ ...without, seats })) found.add('another board')
          }
        })
        // A round of long ago, or one that never was.
        for (const id of [roundId(round, duels.length), roundId(round - 1, 0), -1, 1e9]) expect(tournament.viewFor(state, WATCHER, id).duel).toBeNull()
      })
    }
    expect([...found].slice(0, 12)).toEqual([])
    expect(looks).toBeGreaterThan(5000)
  }, 60_000)

  it('also works for a round against the Reaper, who is watched like anyone else', () => {
    let seen = 0
    playBotTournament(3, 77, (state) => {
      const at = state.duels.findIndex(({ seats }) => seats[1] === reaperSeat(state))
      if (at < 0) return
      const { duel, seats } = tournament.viewFor(state, WATCHER, roundId(state.round, at))
      expect(seats).toEqual(state.duels[at].seats)
      expect(duel!.watching).toBe(true)
      seen++
    })
    expect(seen).toBeGreaterThan(50)
  })
})
