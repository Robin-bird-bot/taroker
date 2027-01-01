import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computerPlayer } from '../../../engine/people'
import { duelOf, roundId, tournament, type TournamentState } from '../../../games/warot/tournament'
import { chooseMove, newMemory, watch } from '../../../games/warot/tournamentBots'

let kept: Record<string, string>
/** Loads everything afresh, as reloading the page does. */
const reload = async () => {
  vi.resetModules()
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept[key] ?? null, setItem: (key: string, value: string) => void (kept[key] = value), removeItem: (key: string) => void delete kept[key] })
  const alone = await import('./store')
  const people = await import('../../table/people')
  const two = await import('../store')
  return { ...alone, people, two }
}
type Loaded = Awaited<ReturnType<typeof reload>>
const FOUR = [4, 7, 12, 2].map((character, i) => computerPlayer(character, [2, 3, 5, 0][i]))
const savedState = (): TournamentState => JSON.parse(kept['taroker.game.tournament']).data.state
const others = (state: TournamentState) => JSON.stringify([state.entrants.slice(1), state.duels])

beforeEach(() => {
  kept = {}
  vi.useFakeTimers()
})
afterEach(() => void vi.useRealTimers())

/** Plays your part as a computer player would, until something is so or it is over. */
function play(game: Loaded, until: (state: TournamentState) => boolean = () => false, seed = 9) {
  let memory = newMemory(seed)
  for (let i = 0; i < 20_000; i++) {
    if (!kept['taroker.game.tournament']) return 'over'
    const state = savedState()
    if (until(state)) return state
    if (tournament.waitingFor(state).includes(0)) {
      const view = tournament.viewFor(state, 0)
      const chosen = chooseMove(view, watch(memory, view))
      memory = chosen.memory
      expect(game.act(chosen.action)).toBe(true)
    } else vi.advanceTimersByTime(300)
  }
  throw new Error('It never ends')
}
const open = (game: Loaded) => {
  game.openTournament()
  game.report({ isBusy: false, isCovered: false })
}

describe('a tournament on this device alone', () => {
  it.each([2, 3, 4])('is played to its end against %i computer players, and nothing is kept of it afterwards', async (count) => {
    const game = await reload()
    game.beginAgainst(FOUR.slice(0, count), 5)
    open(game)
    expect(savedState().entrants).toHaveLength(count + 1)
    expect(play(game)).toBe('over')
    expect(Object.keys(kept).filter((key) => key.startsWith('taroker.game.'))).toEqual([])
    // These are whole tournaments, and the players take their time to think.
  }, 30_000)
  it('goes on after a reload from where it was, with the same players and your hand as you keep it', async () => {
    const before = await reload()
    before.beginAgainst(FOUR, 7)
    open(before)
    play(before, (state) => state.round === 2 && duelOf(state, 0)!.duel.game.phase === 'playing')
    before.arrangeHand(['b', 'a'])
    const saved = kept['taroker.game.tournament']
    expect(JSON.parse(saved).data.hand).toEqual({ round: 2, order: ['b', 'a'] })
    before.closeTournament()
    const after = await reload()
    expect(kept['taroker.game.tournament']).toBe(saved)
    open(after)
    expect(after.people.guestsHere().slice(1).map(({ character }) => character)).toEqual([4, 7, 12, 2])
    expect(play(after)).toBe('over')
  })
  it('is only one of the two at a time: a game for two ends it, and the other way round', async () => {
    const game = await reload()
    game.beginAgainst(FOUR.slice(0, 1), 1)
    expect(Object.keys(kept)).toEqual(expect.arrayContaining(['taroker.game.warot']))
    expect(kept['taroker.game.tournament']).toBeUndefined()
    game.beginAgainst(FOUR.slice(0, 2), 1)
    expect([kept['taroker.game.warot'], typeof kept['taroker.game.tournament']]).toEqual([undefined, 'string'])
    game.beginAgainst([FOUR[2]], 1)
    expect([typeof kept['taroker.game.warot'], kept['taroker.game.tournament']]).toEqual(['string', undefined])
    // Whoever sat at the table is the one you meet.
    expect(game.people.personAt(1)).toMatchObject({ character: 12, color: 5 })
  })
  it('stands still while it is not on the screen', async () => {
    const game = await reload()
    game.beginAgainst(FOUR, 3)
    const start = savedState()
    vi.advanceTimersByTime(60_000)
    expect(savedState()).toEqual(start)
    open(game)
    vi.advanceTimersByTime(3_000)
    expect(others(savedState())).not.toBe(others(start))
    game.closeTournament()
    const left = savedState()
    vi.advanceTimersByTime(60_000)
    expect(savedState()).toEqual(left)
  })
  it('lets nobody at your table move while something is shown or covers it, and the others play on', async () => {
    const game = await reload()
    game.beginAgainst(FOUR, 11)
    open(game)
    // It is the other one's turn, and all the other rounds are still going on.
    play(game, (state) => state.duels.length > 1 && state.duels.every((duel) => duel.game.phase === 'playing' && !duel.end && duel.game.players.every(({ deck }) => deck.length > 15)) && !tournament.waitingFor(state).includes(0))
    for (const rest of [{ isBusy: true, isCovered: false }, { isBusy: false, isCovered: true }]) {
      game.report(rest)
      const before = savedState()
      // Rounds nobody sees are played quickly.
      vi.advanceTimersByTime(1_000)
      const now = savedState()
      expect(duelOf(now, 0)).toEqual(duelOf(before, 0))
      expect(JSON.stringify(now.duels)).not.toBe(JSON.stringify(before.duels))
    }
    game.report({ isBusy: false, isCovered: false })
    const before = savedState()
    vi.advanceTimersByTime(4_000)
    expect(duelOf(savedState(), 0)).not.toEqual(duelOf(before, 0))
  })
  it('shows only the two of a round on its table, and gives the seats back when it is left', async () => {
    const game = await reload()
    game.beginAgainst(FOUR, 11)
    open(game)
    play(game, (state) => duelOf(state, 0)?.duel.game.phase === 'playing')
    const { seats } = duelOf(savedState(), 0)!.duel
    expect(game.people.personAt(1 - seats.indexOf(0)).character).toBe(FOUR[seats.find((seat) => seat !== 0)! - 1].character)
    expect([game.people.mySeat(), game.people.isComputerAt(1 - seats.indexOf(0))]).toEqual([seats.indexOf(0), true])
    game.closeTournament()
    expect(game.people.mySeat()).toBe(0)
  })
  it('lets you watch another round only while you wait, and slows it down to be seen', async () => {
    const game = await reload()
    // Usually the others are done long before you, because nobody sees them.
    let state: TournamentState | 'over' = 'over'
    for (let seed = 1; state === 'over' && seed < 30; seed++) {
      game.closeTournament()
      game.beginAgainst(FOUR, seed)
      open(game)
      state = play(game, (now) => tournament.viewFor(now, 0).stage === 'waiting' && now.duels.some(({ end }) => !end), seed)
    }
    if (state === 'over') throw new Error('Nobody ever waited')
    const at = state.duels.findIndex(({ end }) => !end)
    game.lookInto(roundId(state.round, at))
    game.report({ isBusy: true, isCovered: false })
    const before = savedState()
    vi.advanceTimersByTime(5_000)
    expect(savedState().duels[at]).toEqual(before.duels[at])
    game.report({ isBusy: false, isCovered: false })
    vi.advanceTimersByTime(600)
    expect(savedState().duels[at].game.turns - before.duels[at].game.turns).toBeLessThan(2)
    vi.advanceTimersByTime(6_000)
    expect(savedState().duels[at]).not.toEqual(before.duels[at])
  })
  it.each(['{"version":0,"data":{}}', '{"version":1,"data":{"state":{"entrants":[]},"memories":[],"hand":{}}}', 'oops'])('drops a save it cannot read, with a message: %s', async (text) => {
    kept['taroker.game.tournament'] = text
    const game = await reload()
    const { droppedSaves } = await import('../../saves')
    expect([kept['taroker.game.tournament'], droppedSaves(), game.act({ type: 'nextRound' })]).toEqual([undefined, ['tournament'], false])
  })
})
