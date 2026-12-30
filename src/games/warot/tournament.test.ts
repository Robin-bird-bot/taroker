import { describe, expect, it } from 'vitest'
import { DECK_SIZE, MAX_TAROTS, withPlayer, type WarotState } from './state'
import { pairKey, pairUp, type Pair, type Pairs, type Past } from './pairs'
import { cardsLeft } from './rounds'
import { createTournament, duelOf, tournament, type TournamentAction, type TournamentState } from './tournament'
import { playBotTournament } from './tournamentBots'
import { table } from './testing'

const act = (state: TournamentState, ...actions: TournamentAction[]) =>
  actions.reduce((now, action) => {
    const result = tournament.applyAction(now, action)
    if (!result.ok) throw new Error(result.reason)
    return result.state
  }, state)
const why = (state: TournamentState, action: TournamentAction) => {
  const result = tournament.applyAction(state, action)
  return result.ok ? 'allowed' : result.reason
}
const NAMES = ['Ann', 'Ben', 'Cid', 'Dee']
const everyone = (state: TournamentState, type: 'meet' | 'nextRound') => act(state, ...tournament.waitingFor(state).map((seat): TournamentAction => ({ type, seat })))
/** Everyone has picked a Tarot, and the first pairs stand head to head. */
const begun = (players: number, seed = 5) => act(createTournament(NAMES.slice(0, players), seed), ...NAMES.slice(0, players).map((_, seat): TournamentAction => ({ type: 'pick', seat, option: 0 })))

/** Changes the round that is going on between two of them. */
const inRound = (state: TournamentState, seat: number, change: (game: WarotState) => WarotState): TournamentState => {
  const { at, duel } = duelOf(state, seat)!
  return { ...state, duels: state.duels.with(at, { ...duel, game: change(duel.game) }) }
}
/** The round of this seat is a move away from its end: it wins, loses, or nobody does. `keeps` is how many cards each has in the deck. */
function finish(state: TournamentState, seat: number, result: 'wins' | 'both die' | 'agreed', keeps: [number, number] = [8, 8]): TournamentState {
  const { duel, me } = duelOf(state, seat)!
  const other = duel.seats[1 - me]
  const end = table({ lanes: [result === 'wins' ? '9S' : '7S'] }, { lanes: ['7P'] })
  const ready = inRound(state, seat, (game) => {
    const [mine, theirs] = me === 0 ? [0, 1] : [1, 0]
    const put = (into: WarotState, to: number, from: number) => {
      const { deck, lanes, hand, lost } = end.players[from]
      return withPlayer(into, to, { deck: deck.slice(0, keeps[from]), lanes, hand, lost, begun: true })
    }
    return put(put({ ...game, phase: 'playing', turn: mine, pending: null, tasks: [], opening: [0, 0] }, mine, 0), theirs, 1)
  })
  if (result === 'agreed') return act(ready, { type: 'askDraw', seat, on: true }, { type: 'askDraw', seat: other, on: true })
  const fought = act(ready, { type: 'attack', seat, lane: 0, target: 0 })
  const settled = result === 'both die' ? act(fought, { type: 'tie', seat, choice: 'die' }) : fought
  return act(settled, { type: 'seen', seat }, { type: 'seen', seat: other })
}
/** Both of them look away from the result, take the first card there is, and are ready. */
function arrange(state: TournamentState, ...seats: number[]): TournamentState {
  return seats.reduce((now, seat) => {
    now = act(now, { type: 'nextRound', seat })
    for (let i = 0; i < 20 && tournament.viewFor(now, seat).stage === 'round'; i++) {
      const { duel } = tournament.viewFor(now, seat)
      const step = duel!.step!
      if (step.type === 'arrange' && step.options) now = act(now, { type: 'pick', seat, option: step.options.findIndex((offer) => 'perk' in offer) })
      else now = act(now, { type: 'ready', seat })
    }
    return now
  }, state)
}
/** Every round that is going on is won by the first of the two, and everyone gets ready for the next. */
const playOn = (state: TournamentState) => state.duels.reduce((now, { seats }) => arrange(finish(now, seats[0], 'wins'), ...seats), everyone(state, 'meet'))

describe('who meets whom', () => {
  const nobody: Past = { met: {}, rested: [0, 0, 0, 0], last: { pairs: [], rests: null } }
  const next = (seats: number[], past: Past): [Pairs, Past] => {
    const pairs = pairUp(seats, past)
    const met = { ...past.met }
    for (const pair of pairs.pairs) met[pairKey(pair)] = (met[pairKey(pair)] ?? 0) + 1
    return [pairs, { met, rested: past.rested.map((times, seat) => times + (seat === pairs.rests ? 1 : 0)), last: pairs }]
  }
  const rounds = (seats: number[], many: number, past = nobody) => {
    const all: Pairs[] = []
    for (let i = 0; i < many; i++) {
      let pairs: Pairs
      ;[pairs, past] = next(seats, past)
      all.push(pairs)
    }
    return all
  }

  it('four players: 1-2 and 3-4, then 1-3 and 2-4, then 1-4 and 2-3, then again from the start', () => {
    const three: Pair[][] = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]]
    expect(rounds([0, 1, 2, 3], 7)).toEqual([...three, ...three, three[0]].map((pairs) => ({ pairs, rests: null })))
  })
  it('three players: one of them rests, and it goes round', () => {
    const three = [{ pairs: [[0, 1]], rests: 2 }, { pairs: [[0, 2]], rests: 1 }, { pairs: [[1, 2]], rests: 0 }]
    expect(rounds([0, 1, 2], 6)).toEqual([...three, ...three])
  })
  it('with somebody out, whoever has rested least often rests, and those who have met least often meet', () => {
    // Four rounds with four players, and then the second one is out. 1 and 2 have met twice by then.
    let past = nobody
    for (let i = 0; i < 4; i++) [, past] = next([0, 1, 2, 3], past)
    const [first, second, third] = rounds([0, 2, 3], 3, past)
    expect(new Set([first.rests, second.rests, third.rests])).toEqual(new Set([0, 2, 3]))
    // Two are left: they meet every time.
    expect(rounds([0, 3], 2, past)).toEqual([{ pairs: [[0, 3]], rests: null }, { pairs: [[0, 3]], rests: null }])
  })
})

describe('a tournament', () => {
  it('begins with a Tarot for everyone, picked at the same time. Then the first pairs meet', () => {
    const start = createTournament(NAMES, 5)
    expect(tournament.waitingFor(start)).toEqual([0, 1, 2, 3])
    for (const seat of [0, 1, 2, 3]) expect(tournament.viewFor(start, seat)).toMatchObject({ stage: 'tarot', round: 0, duel: null, options: [{}, {}, {}] })
    const [first, second] = [act(start, { type: 'pick', seat: 2, option: 1 }), begun(4)]
    expect(tournament.viewFor(first, 2)).toMatchObject({ stage: 'waiting', options: null })
    expect(tournament.viewFor(first, 2).rows.map(({ isBusy, tarots, cards }) => [isBusy, tarots.length, cards])).toEqual([[true, 0, 30], [true, 0, 30], [false, 1, 30], [true, 0, 30]])
    expect(why(first, { type: 'pick', seat: 2, option: 1 })).toBe('Not everyone has a Tarot yet.')
    expect(second).toMatchObject({ phase: 'rounds', round: 1, rests: null, duels: [{ seats: [0, 1] }, { seats: [2, 3] }] })
    expect(begun(3)).toMatchObject({ round: 1, rests: 2, duels: [{ seats: [0, 1] }] })
  })

  it('a round begins when both of the two are ready, whatever the others do', () => {
    const state = begun(4)
    expect(why(state, { type: 'draw', seat: 0 })).toBe('Not everyone is ready.')
    const one = act(state, { type: 'meet', seat: 0 })
    expect(tournament.viewFor(one, 1)).toMatchObject({ stage: 'meeting', ready: [true, false], seats: [0, 1] })
    expect(why(one, { type: 'meet', seat: 0 })).toBe('Not everyone is ready.')
    const both = act(one, { type: 'meet', seat: 1 })
    expect(tournament.viewFor(both, 0)).toMatchObject({ stage: 'round', ready: null, duel: { you: 0, phase: 'placing', round: 1 } })
    expect(tournament.viewFor(both, 3)).toMatchObject({ stage: 'meeting', ready: [false, false], duel: { you: 1, phase: 'between' } })
    // In the first round it is a coin that says who goes first.
    const coins = new Set(Array.from({ length: 20 }, (_, seed) => begun(4, seed).duels[0].game.turn))
    expect(coins).toEqual(new Set([0, 1]))
  })

  it('nobody can play in a round that is not theirs', () => {
    const state = everyone(begun(3), 'meet')
    expect(tournament.viewFor(state, 2)).toMatchObject({ stage: 'waiting', duel: null, seats: null, log: [], rests: 2 })
    expect(why(state, { type: 'draw', seat: 2 })).toBe('You are not in this round.')
    expect(why(state, { type: 'meet', seat: 0 })).toBe('You have met already.')
    expect(why(state, { type: 'nextRound', seat: 0 })).toBe('The round is not over.')
  })

  it('after a round the winner picks 1 of 3 and the loser 1 of 5. Who only looks on gets nothing', () => {
    const state = finish(everyone(begun(3), 'meet'), 0, 'wins')
    expect(state.entrants.map(({ wins, lost }) => [wins, lost])).toEqual([[1, false], [0, true], [0, false]])
    // Both look at how it ended for as long as they like.
    for (const seat of [0, 1]) expect(tournament.viewFor(state, seat)).toMatchObject({ stage: 'round', duel: { phase: 'roundEnd', winner: 0, step: null } })
    const on = act(state, { type: 'nextRound', seat: 1 })
    expect(tournament.viewFor(on, 0).duel!.phase).toBe('roundEnd')
    const [winner, loser] = [act(on, { type: 'nextRound', seat: 0 }), on].map((now, seat) => tournament.viewFor(now, seat).duel!.step)
    expect([winner, loser].map((step) => (step?.type === 'arrange' ? step.options?.length : null))).toEqual([3, 5])
    expect(why(on, { type: 'pick', seat: 2, option: 0 })).toBe('You are not in this round.')
    // Nobody is asked who goes first yet: the next opponent is somebody else.
    expect(on.duels[0].game.players.flatMap(({ todo }) => todo.map(({ type }) => type))).toEqual(['arrange', 'arrange'])
  })

  it('what is yours stays with you: cards, lost cards, Tarots, perks and rounds won', () => {
    const first = begun(4)
    const tarots = first.duels.flatMap(({ game }) => game.players.map((player) => player.tarots[0].id))
    const state = playOn(first)
    expect(state).toMatchObject({ round: 2, duels: [{ seats: [0, 2], ready: [false, false], end: null }, { seats: [1, 3] }] })
    // Seat 2 won against 3 with eight cards in the deck and one in play.
    const { game } = state.duels[0]
    expect(game.players.map(({ name }) => name)).toEqual(['Ann', 'Cid'])
    expect(game.wins).toEqual([1, 1])
    expect(state.duels[1].game.wins).toEqual([0, 0])
    expect(game.players.map(({ tarots: [own], spare }) => [own.id, spare.length])).toEqual([[tarots[0], 1], [tarots[2], 1]])
    expect(state.duels[1].game.players.map((player) => [cardsLeft(player), player.lost.length])).toEqual([[8, 1], [8, 1]])
    // No two perks have the same key, or a slot could not tell them apart.
    const keys = state.duels.flatMap((duel) => duel.game.players.flatMap(({ spare }) => spare.map(({ key }) => key)))
    expect(new Set(keys).size).toBe(4)
  })

  it('the next round waits until the last pair is done. Until then the first ones see the board', () => {
    let state = everyone(begun(4), 'meet')
    state = arrange(finish(state, 0, 'wins'), 0, 1)
    expect(state.round).toBe(1)
    expect(tournament.viewFor(state, 0)).toMatchObject({ stage: 'waiting', duel: null, rows: [{ wins: 1, isBusy: false }, { wins: 0, isBusy: false }, { isBusy: true }, { isBusy: true }] })
    state = finish(state, 2, 'wins')
    expect(tournament.viewFor(state, 0).rows.map(({ isBusy }) => isBusy)).toEqual([false, false, true, true])
    state = arrange(state, 2)
    expect(tournament.viewFor(state, 0).rows.map(({ isBusy }) => isBusy)).toEqual([false, false, false, true])
    expect(arrange(state, 3).round).toBe(2)
  })

  it('whoever lost their last round picks who goes first. If both lost or neither did, it is a coin', () => {
    // 0 beats 1 and rests never: in round 2 it meets 2, who has not played yet. Neither has lost.
    const second = playOn(begun(3))
    expect(second).toMatchObject({ round: 2, rests: 1, duels: [{ seats: [0, 2] }] })
    expect(second.duels[0].game.players.map(({ todo }) => todo.length)).toEqual([0, 0])
    // 0 beats 2 as well. Then 1 and 2 meet, and both have lost.
    const third = playOn(second)
    expect(third).toMatchObject({ round: 3, rests: 0, duels: [{ seats: [1, 2] }] })
    expect(third.duels[0].game.players.map(({ todo }) => todo.length)).toEqual([0, 0])
    // 1 beats 2, and meets 0 again. Neither lost.
    const fourth = playOn(third)
    expect(fourth.duels[0].game.players.map(({ todo }) => todo.length)).toEqual([0, 0])
    // 0 beats 1, and meets 2, who lost.
    const fifth = playOn(fourth)
    expect(fifth.duels[0]).toMatchObject({ seats: [0, 2], game: { players: [{ todo: [] }, { todo: [{ type: 'first' }] }] } })
    const ready = everyone(fifth, 'meet')
    expect(tournament.waitingFor(ready)).toEqual([2])
    expect(tournament.viewFor(ready, 2).duel!.step).toEqual({ type: 'first' })
    const dealt = act(ready, { type: 'first', seat: 2, first: 0 })
    expect(dealt.duels[0].game).toMatchObject({ phase: 'placing', round: 5, turn: 0 })
  })

  it('a round nobody wins was lost by both, but not if they agreed on a draw', () => {
    const start = everyone(begun(4), 'meet')
    expect(finish(start, 0, 'both die').entrants.map(({ wins, lost }) => [wins, lost]).slice(0, 2)).toEqual([[0, true], [0, true]])
    const agreed = finish(start, 0, 'agreed')
    expect(agreed.entrants.map(({ wins, lost }) => [wins, lost]).slice(0, 2)).toEqual([[0, false], [0, false]])
  })

  it('whoever has no cards left at the end of a round is out. The others go on, and three of them rest in turn', () => {
    let state = everyone(begun(4), 'meet')
    state = finish(state, 0, 'wins', [8, 0])
    expect(state.phase).toBe('rounds')
    // They see that they have lost the round, and then only the board.
    expect(tournament.viewFor(state, 1)).toMatchObject({ stage: 'round', duel: { phase: 'roundEnd' }, rows: [{ cards: 9 }, { cards: 0 }, {}, {}] })
    state = act(state, { type: 'nextRound', seat: 1 })
    expect(tournament.viewFor(state, 1)).toMatchObject({ stage: 'waiting', duel: null })
    state = arrange(arrange(finish(state, 2, 'wins'), 2, 3), 0)
    expect(state).toMatchObject({ round: 2, duels: [{ seats: [0, 2] }], rests: 3 })
    expect(tournament.viewFor(state, 1)).toMatchObject({ stage: 'waiting', rows: [{}, { cards: 0, isBusy: false }, {}, {}] })
    state = playOn(state)
    expect(state).toMatchObject({ round: 3, duels: [{ seats: [0, 3] }], rests: 2 })
  })

  it('the last one with cards wins the tournament', () => {
    let state = act(finish(everyone(begun(3), 'meet'), 0, 'wins', [8, 0]), { type: 'nextRound', seat: 1 })
    state = arrange(state, 0)
    expect(state).toMatchObject({ round: 2, duels: [{ seats: [0, 2] }], rests: null })
    state = finish(everyone(state, 'meet'), 2, 'wins', [3, 0])
    expect(state).toMatchObject({ phase: 'over', champion: 2 })
    expect(tournament.waitingFor(state)).toEqual([])
    expect(tournament.viewFor(state, 0)).toMatchObject({ phase: 'gameOver', stage: 'over', champion: 2, duel: { phase: 'gameOver', champion: 1 }, rows: [{ cards: 0 }, { cards: 0 }, { cards: 4 }] })
    expect(tournament.viewFor(state, 1)).toMatchObject({ phase: 'gameOver', stage: 'over', champion: 2, duel: null })
    expect(why(state, { type: 'nextRound', seat: 0 })).toBe('The tournament is over.')
  })
  it('it is a draw if the last two run out in the same round, and won by whoever only looked on', () => {
    const last = (rest: 'out' | 'in') => {
      let state = everyone(begun(3), 'meet')
      if (rest === 'out') {
        // 1 is out after the first round. 0 and 2 are left.
        state = everyone(arrange(act(finish(state, 0, 'wins', [8, 0]), { type: 'nextRound', seat: 1 }), 0), 'meet')
      }
      return finish(state, 0, 'both die', [0, 0])
    }
    expect(last('out')).toMatchObject({ phase: 'over', champion: null })
    expect(tournament.viewFor(last('out'), 0).duel).toMatchObject({ phase: 'gameOver', champion: null })
    expect(last('in')).toMatchObject({ phase: 'over', champion: 2 })
    // For these two it was a round like any other.
    expect(tournament.viewFor(last('in'), 0).duel).toMatchObject({ phase: 'roundEnd', winner: null })
  })
})

it('whole tournaments between computer players all finish, and nothing is wrong on the way', { timeout: 60_000 }, () => {
  const seen = { champions: new Set<number | null>(), outEarly: 0 }
  for (let seed = 1; seed <= 60; seed++) {
    const players = 3 + (seed % 2)
    let round = 0
    const end = playBotTournament(players, seed * 7919, (state) => {
      for (const [seat, { player }] of state.entrants.entries()) {
        const mine = duelOf(state, seat)
        const now = mine ? mine.duel.game.players[mine.me] : player
        const cards = [...now.deck, ...now.hand, ...now.lanes, ...now.lost].filter((held) => held !== null)
        if (cards.length !== DECK_SIZE || new Set(cards.map(({ key }) => key)).size !== DECK_SIZE) throw new Error(`Seed ${seed}: player ${seat} has ${cards.length} cards`)
      }
      if (state.round === round) return
      round = state.round
      const inPlay = state.duels.flatMap(({ seats }) => seats)
      const rows = tournament.viewFor(state, 0).rows
      // Everyone with cards is in a round or rests, and nobody else is.
      expect([...inPlay, ...(state.rests === null ? [] : [state.rests])].sort()).toEqual(rows.flatMap(({ cards }, seat) => (cards > 0 ? [seat] : [])))
      expect(Math.max(...rows.map(({ tarots }) => tarots.length))).toBeLessThanOrEqual(MAX_TAROTS)
      if (state.duels.length === 1 && state.rests === null) seen.outEarly++
      if (seed <= 6) expect(JSON.parse(JSON.stringify(state))).toEqual(state)
    })
    seen.champions.add(end.champion)
    const left = tournament.viewFor(end, 0).rows.flatMap(({ cards }, seat) => (cards > 0 ? [seat] : []))
    expect(left).toEqual(end.champion === null ? [] : [end.champion])
  }
  expect([...seen.champions].filter((seat) => seat !== null).sort()).toEqual([0, 1, 2, 3])
  expect(seen.outEarly).toBeGreaterThan(0)
})
