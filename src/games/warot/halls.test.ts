import { describe, expect, it } from 'vitest'
import { card } from './testing'
import { goodsOf, withGoods } from './goods'
import { biddersOf, halls, sitTogether } from './halls'
import { STANDARD, type WarotSettings } from './settings'
import type { Lot, WarotState } from './state'
import { createTournament, hallOf, tournament, type TournamentAction, type TournamentState } from './tournament'
import { chooseMove, newMemory, quickly, watch } from './tournamentBots'

/** Lets computer players play until this is so. */
function until(state: TournamentState, test: (state: TournamentState) => boolean, seed = 5): TournamentState {
  const memories = Array.from({ length: state.entrants.length + 1 }, (_, seat) => newMemory(seed + seat))
  for (let step = 0; step < 30_000 && !test(state); step++) {
    const waiting = tournament.waitingFor(state)
    const seat = waiting[step % waiting.length]
    const view = tournament.viewFor(state, seat)
    const { action, memory } = chooseMove(view, watch(memories[seat], view), quickly(1))
    memories[seat] = memory
    const result = tournament.applyAction(state, action)
    if (!result.ok) throw new Error(result.reason)
    state = result.state
  }
  if (!test(state)) throw new Error('It never came to that.')
  return state
}
const play = (state: TournamentState, ...actions: TournamentAction[]) => actions.reduce((now, action) => {
  const result = tournament.applyAction(now, action)
  if (!result.ok) throw new Error(result.reason)
  return result.state
}, state)
const names = (count: number) => Array.from({ length: count }, (_, i) => `P${i}`)
const start = (count: number, settings: Partial<WarotSettings> = {}, seed = 9) => createTournament(names(count), seed, { ...STANDARD, every: 1, ...settings })
const isAuction = ({ phase }: TournamentState) => phase === 'auction'
const lot = (...bidders: number[]): Lot => ({ key: 'tied', ware: { item: 'battle' }, minimum: 0, tied: true, bids: bidders.map((by) => ({ by, gem: 50, worth: 50, open: true })) })

describe('who sits at which auction', () => {
  const NEVER = { together: {}, last: [], tied: [] }
  it('is one auction up to five players, and two halves from six', () => {
    expect([2, 3, 5].map((count) => halls([0, 1, 2, 3, 4].slice(0, count), NEVER, 5)[0].length)).toEqual([1, 1, 1])
    for (const count of [6, 7, 8]) {
      const [both] = halls([0, 1, 2, 3, 4, 5, 6, 7].slice(0, count), NEVER, 5)
      expect(both.map(({ length }) => length)).toEqual([Math.floor(count / 2), Math.ceil(count / 2)])
      expect(both.flat().sort()).toHaveLength(count)
    }
  })
  it('changes every time, until everybody has sat with everybody', () => {
    for (let seed = 1; seed < 15; seed++) for (const count of [6, 7, 8]) {
      const seats = [0, 1, 2, 3, 4, 5, 6, 7].slice(0, count)
      let past: Parameters<typeof halls>[1] = NEVER
      for (let i = 0; i < 7; i++) {
        const [both] = halls(seats, past, seed * 100 + i)
        expect(past.last.map((one) => one.join())).not.toContain(both[0].join())
        past = { together: sitTogether(past.together, both), last: both, tied: [] }
      }
      expect(Object.keys(past.together)).toHaveLength((count * (count - 1)) / 2)
      expect(Math.max(...Object.values(past.together))).toBeLessThan(6)
    }
  })
  it('those who are tied on a lot stay together', () => {
    for (let seed = 1; seed < 20; seed++) for (const [a, b] of [[0, 7], [2, 3], [1, 6]]) {
      const [both] = halls([0, 1, 2, 3, 4, 5, 6, 7], { ...NEVER, tied: [lot(a, b)], together: { [`${a}-${b}`]: 5 }, last: [[a, b]] }, seed)
      expect(both.some((seats) => seats.includes(a) && seats.includes(b))).toBe(true)
    }
  })
})

describe('the auction of a tournament', () => {
  it('is after every X - 1 rounds, when all rounds are over, for everybody who has cards left', () => {
    const state = until(start(4, { every: 0 }), isAuction)
    expect([state.round, state.halls!.length, state.halls![0].seats]).toEqual([3, 1, [0, 1, 2, 3]])
    // Everybody is paid for all of those rounds.
    for (const player of state.halls![0].game.players) expect(goodsOf(player).owed).toEqual([])
  })
  it('two go on next to each other, and the next round waits for both', () => {
    const state = until(start(6), isAuction)
    expect(state.halls!.map(({ seats }) => seats.length)).toEqual([3, 3])
    const [first, second] = state.halls!.map(({ seats }) => seats)
    const isDone = (now: TournamentState, seats: number[]) => seats.every((seat) => !tournament.waitingFor(now).includes(seat))
    let now = state
    // Only those of the first one do anything.
    const memories = names(7).map((_, seat) => newMemory(seat))
    while (now.phase === 'auction' && !isDone(now, first)) {
      const seat = tournament.waitingFor(now).find((one) => first.includes(one))!
      const view = tournament.viewFor(now, seat)
      const { action, memory } = chooseMove(view, memories[seat], quickly(1))
      memories[seat] = memory
      now = play(now, action)
    }
    expect([now.phase, now.round, isDone(now, second)]).toEqual(['auction', 1, false])
    expect(tournament.viewFor(now, first[0])).toMatchObject({ stage: 'waiting', hall: null })
    expect(tournament.viewFor(now, second[0]).stage).toBe('auction')
    expect(until(now, ({ phase }) => phase === 'rounds').round).toBe(2)
  })
  it('everybody knows who sits where, and nothing of what happens at the other one', () => {
    const state = until(start(6), isAuction)
    const [first, second] = state.halls!
    const view = tournament.viewFor(state, first.seats[1])
    expect([view.halls, view.hall!.seats, view.hall!.game.you]).toEqual([[first.seats, second.seats], first.seats, 1])
    const changed = { ...state, halls: [first, { ...second, game: second.game.players.reduce<WarotState>((game, _, seat) => withGoods(game, seat, { gems: [100], items: [], spoils: [] }), { ...second.game, auction: { ...second.game.auction!, lots: [] } }) }] }
    expect(JSON.stringify(tournament.viewFor(changed, first.seats[1]))).toBe(JSON.stringify(view))
  })
  it('what somebody won goes with them into the next round', () => {
    const state = until(start(4), isAuction)
    const { seats, game } = state.halls![0]
    const won = withGoods(game, 2, { items: ['holy', 'battle'], gems: [25] })
    const next = until({ ...state, halls: [{ seats, game: { ...won, players: won.players.map((player) => ({ ...player, todo: player.todo.filter(({ type }) => type === 'arrange') })) } }] }, ({ phase }) => phase === 'rounds')
    const duel = next.duels.find((one) => one.seats.includes(seats[2]))!
    expect(goodsOf(duel.game.players[duel.seats.indexOf(seats[2])]).items).toEqual(['holy', 'battle'])
  })
  it('the Reaper is never there, but fights with a War item if the other has any', () => {
    let state = start(5)
    for (let round = 1; round < 4; round++) {
      const begun = until(state, ({ duels, round: now }) => now === round && duels.length > 0)
      const his = begun.duels.find(({ seats }) => seats.includes(5))
      if (his) {
        expect(goodsOf(his.game.players[1]).items).toHaveLength(goodsOf(his.game.players[0]).items.length > 0 ? 1 : 0)
        expect([goodsOf(his.game.players[1]).gems, goodsOf(his.game.players[1]).tomes]).toEqual([[], []])
        expect(his.game.players[1].tarots.some(({ id }) => id === 'hierophant' || id === 'wheel-of-fortune')).toBe(false)
      }
      const auction = until(begun, isAuction)
      for (const { seats } of auction.halls!) expect(seats).not.toContain(5)
      state = until(auction, (now) => now.round > round || now.phase === 'over')
    }
  })
  it('a lot that was tied comes back where all of its bidders are, with the right names', () => {
    const before = until(start(6), (now) => now.round === 2 && now.phase === 'rounds')
    const state = until({ ...before, unsold: [lot(1, 4)] }, isAuction)
    const there = state.halls!.find(({ seats }) => seats.includes(1))!
    expect(there.seats).toContain(4)
    expect(biddersOf(there.game.auction!.lots[0])).toEqual([there.seats.indexOf(1), there.seats.indexOf(4)])
    expect(state.unsold).toEqual([])
  })
  it('it is gone when one of them is out of the game', () => {
    const before = until(start(6), (now) => now.round === 2 && now.phase === 'rounds' && now.duels.every(({ end }) => !end))
    const state = until({ ...before, unsold: [lot(1, 4)] }, ({ duels }) => duels.every(({ end }) => end !== null) )
    const mine = state.duels.findIndex(({ seats }) => seats.includes(4))
    const { seats, game } = state.duels[mine]
    const me = seats.indexOf(4)
    const out = { ...game, players: game.players.map((player, seat) => (seat === me ? { ...player, deck: [], hand: [], lanes: [], todo: [] } : player)) }
    const next = until({ ...state, duels: state.duels.with(mine, { ...state.duels[mine], game: out }) }, ({ phase, round }) => phase !== 'rounds' || round > 2)
    expect([next.phase, next.halls!.flatMap((hall) => hall.seats).includes(4), next.unsold]).toEqual(['auction', false, []])
    for (const hall of next.halls!) expect(hall.game.auction!.lots.some(({ key }) => key === 'tied')).toBe(false)
  })
  it('waits for a later one when its bidders cannot all be in the same half', () => {
    const before = until(start(6), (now) => now.round === 2 && now.phase === 'rounds')
    // Four of them on one lot, and only three at one auction.
    const state = until({ ...before, unsold: [lot(0, 1, 2, 3)] }, isAuction)
    if (state.halls!.length === 2) expect(state.unsold).toHaveLength(1)
    const next = until(state, (now) => now.phase === 'rounds' || now.phase === 'over')
    expect(next.unsold!.some(({ key, bids }) => key === 'tied' && bids.map(({ by }) => by).join() === '0,1,2,3')).toBe(true)
  })
  it('a lot that is tied at one of the two belongs to those two afterwards', () => {
    const state = until(start(6), isAuction)
    const [hall, other] = state.halls!
    const tied = { ...lot(0, 2), key: 'new' }
    const done = (game: WarotState): WarotState => ({ ...game, players: game.players.map((player) => ({ ...player, todo: [{ type: 'settled' as const }] })), auction: { ...game.auction!, stage: 'over' } })
    const over = { ...state, halls: [{ ...hall, game: { ...done(hall.game), unsold: [tied] } }, { ...other, game: done(other.game) }] }
    const next = play(over, ...[...hall.seats, ...other.seats].map((seat): TournamentAction => ({ type: 'seen', seat })))
    expect(next.unsold!.map(({ key, bids }) => [key, bids.map(({ by }) => by)])).toEqual([['new', [hall.seats[0], hall.seats[2]]]])
  })
  it('somebody who kept cards in the hand after a draw can be at an auction as well', () => {
    const state = until(start(6), isAuction)
    const [hall, other] = state.halls!
    const game = { ...hall.game, players: hall.game.players.map((player) => ({ ...player, hand: [{ key: 'kept', card: card('5S') }] })) }
    const now = { ...state, halls: [{ ...hall, game }, other] }
    for (const seat of hall.seats) expect(tournament.viewFor(now, seat).hall!.game.hand.map((held) => held.card)).toEqual([card('5S')])
  })
  it('tournaments from before there were auctions go on', () => {
    const { halls: _, unsold: __, together: ___, satWith: ____, ...old } = until(start(5, { auc: 0, spell: 0, field: 0 }), ({ round }) => round === 2)
    expect(until(old as TournamentState, ({ phase }) => phase === 'over').phase).toBe('over')
  })
  it('only the auction can be used while it goes on', () => {
    const state = until(start(3), isAuction)
    for (const type of ['meet', 'nextRound'] as const) expect(tournament.applyAction(state, { type, seat: 0 })).toMatchObject({ ok: false })
    expect(hallOf(state, 7)).toBeNull()
  })
})
