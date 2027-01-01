import { describe, expect, it } from 'vitest'
import { shuffle } from '../../engine/random'
import { fits, newTarot, ranksFor } from './picks'
import { newPlayer } from './rules'
import { CARDS_ONLY, NORMAL } from './settings'
import { TAROT_IDS, withPlayer, type Perk, type PerkId, type Player, type WarotState } from './state'
import { pairKey, pairUp, type Pair, type Pairs, type Past } from './pairs'
import { newReaper } from './reaper'
import { cardsLeft } from './rounds'
import { createTournament, duelOf, reaperSeat, roundId, tournament, type TournamentAction, type TournamentState } from './tournament'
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
const NAMES = ['Ann', 'Ben', 'Cid', 'Dee', 'Alex', 'Fay', 'Gus', 'Hal']
const everyone = (state: TournamentState, type: 'meet' | 'nextRound') => act(state, ...tournament.waitingFor(state).map((seat): TournamentAction => ({ type, seat })))
/** Everyone has picked a Tarot, and the first pairs stand head to head. */
const begun = (players: number, seed = 5) => act(createTournament(NAMES.slice(0, players), seed, CARDS_ONLY), ...NAMES.slice(0, players).map((_, seat): TournamentAction => ({ type: 'pick', seat, option: 0 })))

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
      // For a tie nobody has the Tarot they picked. It could make one of the two cards stronger.
      return withPlayer(into, to, { deck: deck.slice(0, keeps[from]), lanes, hand, lost, begun: true, ...(result === 'both die' && { tarots: [] }) })
    }
    return put(put({ ...game, phase: 'playing', turn: mine, pending: null, tasks: [], opening: [0, 0] }, mine, 0), theirs, 1)
  })
  if (result === 'agreed') return act(ready, { type: 'askDraw', seat, on: true }, { type: 'askDraw', seat: other, on: true })
  const fought = act(ready, { type: 'attack', seat, lane: 0, target: 0 })
  const settled = result === 'both die' ? act(fought, { type: 'tie', seat, choice: 'die' }) : fought
  return act(settled, { type: 'seen', seat }, { type: 'seen', seat: other })
}
/** The two of a round, without the Reaper. */
const peopleIn = (state: TournamentState, { seats }: { seats: Pair }) => seats.filter((seat) => seat !== reaperSeat(state))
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
/** This one says who goes first, once everybody is ready. */
const ask = (state: TournamentState, seat: number) => act(everyone(state, 'meet'), { type: 'first', seat, first: 0 })
/** Every round that is going on is won by the first of the two, and everyone gets ready for the next. */
const playOn = (state: TournamentState) => state.duels.reduce((now, { seats }) => arrange(finish(now, seats[0], 'wins'), ...peopleIn(now, { seats })), state.duels.some((duel) => !duel.ready.every(Boolean)) ? everyone(state, 'meet') : state)

describe('who meets whom', () => {
  const nobody: Past = { met: {}, faced: [0, 0, 0, 0], last: { pairs: [], odd: null } }
  const next = (seats: number[], past: Past): [Pairs, Past] => {
    const pairs = pairUp(seats, past)
    const met = { ...past.met }
    for (const pair of pairs.pairs) met[pairKey(pair)] = (met[pairKey(pair)] ?? 0) + 1
    return [pairs, { met, faced: past.faced.map((times, seat) => times + (seat === pairs.odd ? 1 : 0)), last: pairs }]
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
    expect(rounds([0, 1, 2, 3], 7)).toEqual([...three, ...three, three[0]].map((pairs) => ({ pairs, odd: null })))
  })
  it('three players: one of them is left over, and it goes round', () => {
    const three = [{ pairs: [[0, 1]], odd: 2 }, { pairs: [[0, 2]], odd: 1 }, { pairs: [[1, 2]], odd: 0 }]
    expect(rounds([0, 1, 2], 6)).toEqual([...three, ...three])
  })
  it('three to eight players: after enough rounds everybody has met everybody equally often and faced the Reaper equally often, never the same twice in a row', () => {
    // So many rounds until it begins again.
    for (const [count, cycle] of [[3, 3], [4, 3], [5, 5], [6, 5], [7, 7], [8, 7]]) {
      const seats = Array.from({ length: count }, (_, seat) => seat)
      const all = rounds(seats, cycle * 4, { met: {}, faced: seats.map(() => 0), last: { pairs: [], odd: null } })
      all.forEach(({ pairs, odd }, i) => {
        // Nobody is left out, and nobody is there twice.
        expect([...pairs.flat(), ...(odd === null ? [] : [odd])].sort()).toEqual(seats)
        const last = all[i - 1]
        if (!last) return
        expect(pairs.map(pairKey).filter((pair) => last.pairs.map(pairKey).includes(pair))).toEqual([])
        if (odd !== null) expect(odd).not.toBe(last.odd)
      })
      for (let times = 1; times <= 4; times++) {
        const until = all.slice(0, cycle * times)
        const met = until.flatMap(({ pairs }) => pairs.map(pairKey))
        for (const one of seats) for (const two of seats.slice(one + 1)) expect(met.filter((pair) => pair === pairKey([one, two]))).toHaveLength(times)
        for (const seat of seats) expect(until.filter(({ odd }) => odd === seat)).toHaveLength(count % 2 ? times : 0)
      }
    }
  })
  it('with somebody out, whoever has faced the Reaper least often faces him, and those who have met least often meet', () => {
    // Four rounds with four players, and then the second one is out. 1 and 2 have met twice by then.
    let past = nobody
    for (let i = 0; i < 4; i++) [, past] = next([0, 1, 2, 3], past)
    const [first, second, third] = rounds([0, 2, 3], 3, past)
    expect(new Set([first.odd, second.odd, third.odd])).toEqual(new Set([0, 2, 3]))
    // Two are left: they meet every time.
    expect(rounds([0, 3], 2, past)).toEqual([{ pairs: [[0, 3]], odd: null }, { pairs: [[0, 3]], odd: null }])
  })
})

describe('a tournament', () => {
  it('begins with a Tarot for everyone, picked at the same time. Then the first pairs meet', () => {
    const start = createTournament(NAMES.slice(0, 4), 5, CARDS_ONLY)
    expect(tournament.waitingFor(start)).toEqual([0, 1, 2, 3])
    for (const seat of [0, 1, 2, 3]) expect(tournament.viewFor(start, seat)).toMatchObject({ stage: 'tarot', round: 0, duel: null, options: [{}, {}, {}] })
    const [first, second] = [act(start, { type: 'pick', seat: 2, option: 1 }), begun(4)]
    expect(tournament.viewFor(first, 2)).toMatchObject({ stage: 'waiting', options: null })
    expect(tournament.viewFor(first, 2).rows.map(({ doing, tarots, cards }) => [doing, tarots.length, cards])).toEqual([['choosing', 0, 30], ['choosing', 0, 30], ['ready', 1, 30], ['choosing', 0, 30]])
    // The others see that they are ready, and not with which Tarot.
    expect(tournament.viewFor(first, 0).rows[2]).toMatchObject({ doing: 'ready', tarots: [] })
    expect(why(first, { type: 'pick', seat: 2, option: 1 })).toBe('Not everyone has a Tarot yet.')
    expect(second).toMatchObject({ phase: 'rounds', round: 1, duels: [{ seats: [0, 1] }, { seats: [2, 3] }] })
    expect(begun(3)).toMatchObject({ round: 1, duels: [{ seats: [0, 1] }, { seats: [2, 3] }] })
  })

  it('five players: two rounds between them and one against the Reaper at the same time', () => {
    const state = begun(5)
    expect(state.duels.map(({ seats }) => seats)).toEqual([[0, 1], [2, 3], [4, reaperSeat(state)]])
    // No two perks can ever have the same key.
    const ids = [1, 2, 3].flatMap((round) => [0, 1, 2, 3].map((at) => roundId(round, at)))
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('seven and eight players: four rounds at the same time', () => {
    const [seven, eight] = [begun(7), begun(8)]
    expect(seven.duels.map(({ seats }) => seats)).toEqual([[0, 1], [2, 3], [4, 5], [6, reaperSeat(seven)]])
    expect(eight.duels.map(({ seats }) => seats)).toEqual([[0, 1], [2, 3], [4, 5], [6, 7]])
    for (const seat of NAMES.keys()) expect(tournament.viewFor(eight, seat)).toMatchObject({ stage: 'meeting', seats: eight.duels[seat >> 1].seats })
    const later = playOn(playOn(eight))
    expect(later.round).toBe(3)
    expect(Object.values(later.met)).toEqual(Array(12).fill(1))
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
    expect(both.duels[0].game.log[0]).toEqual({ type: 'round', round: 1, first: both.duels[0].game.turn, coin: true })
    // In the first round it is a coin that says who goes first.
    const coins = new Set(Array.from({ length: 20 }, (_, seed) => begun(4, seed).duels[0].game.turn))
    expect(coins).toEqual(new Set([0, 1]))
  })

  it('nobody can play in a round that is not theirs', () => {
    const state = everyone(begun(4), 'meet')
    expect(why(state, { type: 'meet', seat: 0 })).toBe('You have met already.')
    expect(why(state, { type: 'nextRound', seat: 0 })).toBe('The round is not over.')
    // Whoever is out is in no round at all.
    const one = act(finish(state, 0, 'wins', [8, 0]), { type: 'nextRound', seat: 1 })
    const on = arrange(arrange(finish(one, 2, 'wins'), 2, 3), 0)
    expect(tournament.viewFor(on, 1)).toMatchObject({ stage: 'waiting', duel: null, seats: null, log: [] })
    expect(why(on, { type: 'draw', seat: 1 })).toBe('You are not in this round.')
  })

  it('after a round the winner picks 1 of 3 and the loser 1 of 5', () => {
    const state = finish(everyone(begun(3), 'meet'), 0, 'wins')
    expect(state.entrants.map(({ wins, losses, lost }) => [wins, losses, lost])).toEqual([[1, 0, false], [0, 1, true], [0, 0, false]])
    // Both look at how it ended for as long as they like.
    for (const seat of [0, 1]) expect(tournament.viewFor(state, seat)).toMatchObject({ stage: 'round', duel: { phase: 'roundEnd', winner: 0, step: null } })
    const on = act(state, { type: 'nextRound', seat: 1 })
    expect(tournament.viewFor(on, 0).duel!.phase).toBe('roundEnd')
    const [winner, loser] = [act(on, { type: 'nextRound', seat: 0 }), on].map((now, seat) => tournament.viewFor(now, seat).duel!.step)
    expect([winner, loser].map((step) => (step?.type === 'arrange' ? step.options?.length : null))).toEqual([3, 5])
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
    expect(tournament.viewFor(state, 0)).toMatchObject({ stage: 'waiting', duel: null, rows: [{ wins: 1, doing: 'ready' }, { wins: 0, doing: 'ready' }, { doing: 'fighting' }, { doing: 'fighting' }] })
    state = finish(state, 2, 'wins')
    expect(tournament.viewFor(state, 0).rows.map(({ doing }) => doing)).toEqual(['ready', 'ready', 'choosing', 'choosing'])
    state = arrange(state, 2)
    expect(tournament.viewFor(state, 0).rows.map(({ doing }) => doing)).toEqual(['ready', 'ready', 'ready', 'choosing'])
    // What the others chose is on the board only once the next round is known. Your own is there at once.
    const tarots = (now: TournamentState, you: number, seat: number) => JSON.stringify(tournament.viewFor(now, you).rows[seat].tarots)
    const chosen = state.duels[1].game.players[0]
    expect(tarots(state, 2, 2)).toBe(JSON.stringify(chosen.tarots))
    expect(tarots(state, 0, 2)).toBe(JSON.stringify(state.duels[1].end!.game.players[0].tarots))
    const next = arrange(state, 3)
    expect([next.round, tarots(next, 0, 2)]).toEqual([2, JSON.stringify(chosen.tarots)])
  })

  it('whoever lost their last round picks who goes first. If both lost or neither did, it is a coin', () => {
    // 0 beats 1, and 2 beats the Reaper. In round 2 they meet, and neither has lost. 1 has, and faces the Reaper.
    const second = playOn(begun(3))
    expect(second).toMatchObject({ round: 2, duels: [{ seats: [0, 2] }, { seats: [1, 3] }] })
    const asked = (state: TournamentState) => state.duels.map(({ game }) => game.players.map(({ todo }) => todo.map(({ type }) => type).join()))
    expect(asked(second)).toEqual([['', ''], ['first', '']])
    // 0 beats 2 as well, and 1 beats the Reaper. Now 2 is the only one who lost.
    const third = playOn(ask(second, 1))
    expect(third).toMatchObject({ round: 3, duels: [{ seats: [1, 2] }, { seats: [0, 3] }] })
    expect(asked(third)).toEqual([['', 'first'], ['', '']])
    const ready = everyone(third, 'meet')
    expect(tournament.waitingFor(ready)).toContain(2)
    expect(tournament.viewFor(ready, 2).duel!.step).toEqual({ type: 'first' })
    const picked = act(ready, { type: 'first', seat: 2, first: 0 }).duels[0].game
    expect(picked).toMatchObject({ phase: 'placing', round: 3, turn: 0 })
    expect(picked.log[0]).toEqual({ type: 'round', round: 3, first: 0 })
    // After a round nobody won it is a coin for these two, because both have lost.
    let tied = everyone(begun(4), 'meet')
    for (const seat of [0, 2]) tied = arrange(finish(tied, seat, 'both die'), seat, seat + 1)
    expect(asked(tied)).toEqual([['', ''], ['', '']])
  })

  it('a round nobody wins counts for neither. For who goes first next both lost it, but not if they agreed on a draw', () => {
    const start = everyone(begun(4), 'meet')
    const tally = (state: TournamentState) => state.entrants.map(({ wins, losses, lost }) => [wins, losses, lost]).slice(0, 2)
    expect(tally(finish(start, 0, 'both die'))).toEqual([[0, 0, true], [0, 0, true]])
    expect(tally(finish(start, 0, 'agreed'))).toEqual([[0, 0, false], [0, 0, false]])
  })

  it('whoever has no cards left at the end of a round is out. The others go on, and the Reaper comes', () => {
    let state = everyone(begun(4), 'meet')
    state = finish(state, 0, 'wins', [8, 0])
    expect(state.phase).toBe('rounds')
    // They see that they have lost the round, and then only the board.
    expect(tournament.viewFor(state, 1)).toMatchObject({ stage: 'round', duel: { phase: 'roundEnd' }, rows: [{ cards: 9 }, { cards: 0 }, {}, {}] })
    state = act(state, { type: 'nextRound', seat: 1 })
    expect(tournament.viewFor(state, 1)).toMatchObject({ stage: 'waiting', duel: null })
    state = arrange(arrange(finish(state, 2, 'wins'), 2, 3), 0)
    expect(state).toMatchObject({ round: 2, duels: [{ seats: [0, 2] }, { seats: [3, 4] }] })
    expect(tournament.viewFor(state, 1)).toMatchObject({ stage: 'waiting', rows: [{}, { cards: 0, doing: 'ready' }, {}, {}], pairs: [[0, 2], [3, 4]] })
    state = playOn(ask(state, 3))
    expect(state).toMatchObject({ round: 3, duels: [{ seats: [0, 3] }, { seats: [2, 4] }] })
  })

  it('the last one with cards wins the tournament. With two left the Reaper does not come any more', () => {
    let state = arrange(finish(everyone(begun(3), 'meet'), 2, 'wins'), 2)
    state = arrange(act(finish(state, 0, 'wins', [8, 0]), { type: 'nextRound', seat: 1 }), 0)
    expect(state.duels.map(({ seats }) => seats)).toEqual([[0, 2]])
    state = finish(everyone(state, 'meet'), 2, 'wins', [3, 0])
    expect(state).toMatchObject({ phase: 'over', champion: 2 })
    expect(tournament.waitingFor(state)).toEqual([])
    expect(tournament.viewFor(state, 0)).toMatchObject({ phase: 'gameOver', stage: 'over', champion: 2, duel: { phase: 'gameOver', champion: 1 }, rows: [{ cards: 0 }, { cards: 0 }, { cards: 4 }] })
    expect(tournament.viewFor(state, 1)).toMatchObject({ phase: 'gameOver', stage: 'over', champion: 2, duel: null })
    expect(why(state, { type: 'nextRound', seat: 0 })).toBe('The tournament is over.')
  })
  it('it is a draw if the last two run out in the same round', () => {
    let state = arrange(finish(everyone(begun(3), 'meet'), 2, 'wins'), 2)
    state = everyone(arrange(act(finish(state, 0, 'wins', [8, 0]), { type: 'nextRound', seat: 1 }), 0), 'meet')
    state = finish(state, 0, 'both die', [0, 0])
    expect(state).toMatchObject({ phase: 'over', champion: null })
    expect(tournament.viewFor(state, 0).duel).toMatchObject({ phase: 'gameOver', champion: null })
  })
  it('the last one with cards has not won before their round against the Reaper is over', () => {
    const state = finish(everyone(begun(3), 'meet'), 0, 'both die', [0, 0])
    expect(state).toMatchObject({ phase: 'rounds', champion: null })
    // For these two it was a round like any other, and now they wait.
    expect(tournament.viewFor(state, 0).duel).toMatchObject({ phase: 'roundEnd', winner: null })
    const waits = act(state, { type: 'nextRound', seat: 0 }, { type: 'nextRound', seat: 1 })
    expect(tournament.viewFor(waits, 0).stage).toBe('waiting')
    expect(finish(waits, 2, 'wins')).toMatchObject({ phase: 'over', champion: 2, entrants: [{}, {}, { wins: 1, losses: 0 }] })
    // He can take the last cards of everyone, but he does not win.
    const nobody = finish(waits, 3, 'wins', [8, 0])
    expect(nobody).toMatchObject({ phase: 'over', champion: null, entrants: [{}, {}, { wins: 0, losses: 1 }] })
    expect(tournament.viewFor(nobody, 0).stage).toBe('over')
  })
})

describe('the Reaper', () => {
  const attached = ({ tarots }: Player) => tarots.flatMap(({ perks }) => perks.filter((perk) => perk !== null))
  it('is always ready, picks nothing afterwards, and is no player of the tournament', () => {
    const state = begun(3)
    expect(state.duels[1]).toMatchObject({ seats: [2, 3], ready: [false, true], game: { players: [{ name: 'Cid' }, { name: 'The Reaper' }], wins: [0, 0] } })
    expect(tournament.waitingFor(state)).toEqual([0, 1, 2])
    expect(tournament.viewFor(state, 2)).toMatchObject({ stage: 'meeting', ready: [false, true], seats: [2, 3], rows: [{}, {}, {}] })
    // Only the one who faces him has something to do after the round, like after any other.
    const lost = finish(everyone(state, 'meet'), 3, 'wins')
    expect(tournament.waitingFor(lost).filter((seat) => seat > 1)).toEqual([2])
    expect(lost.entrants[2]).toMatchObject({ wins: 0, losses: 1, lost: true })
    const looked = act(lost, { type: 'nextRound', seat: 2 })
    expect(tournament.viewFor(looked, 2).duel!.step).toMatchObject({ type: 'arrange', options: [{}, {}, {}, {}, {}] })
    expect(tournament.waitingFor(arrange(lost, 2)).filter((seat) => seat > 1)).toEqual([])
    expect(tournament.viewFor(lost, 0).rows).toHaveLength(3)
  })
  it('a draw against him counts for neither, however it comes about', () => {
    // Without Tarots, which could do something on the way.
    const start = inRound(everyone(begun(3), 'meet'), 2, (game) => [0, 1].reduce((now, me) => withPlayer(now, me, { tarots: [] }), game))
    for (const how of ['both die', 'agreed'] as const) expect(finish(start, 2, how).entrants[2]).toMatchObject({ wins: 0, losses: 0 })
  })
  it('is as strong as anyone can be, also with every slot full', () => {
    // Perks of all kinds, for as many ranks as there are.
    const perks: Perk[] = (['strong', 'sturdy', 'curse', 'scout', 'kamikaze', 'relentless', 'inspiring', 'mighty', 'surprise', 'time-bomb'] as PerkId[]).map((id, i) => ({ key: `${i}`, id, ranks: ranksFor(id).slice(i * 2, i * 2 + 2).slice(0, 2) }))
    for (let seed = 1; seed <= 300; seed++) {
      const tarots = shuffle(TAROT_IDS, seed)[0].slice(0, seed % 4).map(newTarot)
      const slots = tarots.flatMap((tarot) => tarot.perks.map((_, slot) => ({ tarot, slot })))
      for (const [i, { tarot, slot }] of slots.entries()) if (perks[i]?.ranks.length) tarot.perks[slot] = perks[i]
      const [you] = newPlayer('You', 0, seed, NORMAL)
      const across = { ...you, deck: you.deck.slice(0, 1 + (seed % 29)), tarots }
      sameStrength(newReaper(across, '3', seed, NORMAL)[0], across)
    }
  })
  function sameStrength(he: Player, you: Player) {
    expect([cardsLeft(he), he.tarots.length, attached(he).map(({ ranks }) => ranks.length).sort()]).toEqual([cardsLeft(you), you.tarots.length, attached(you).map(({ ranks }) => ranks.length).sort()])
    expect([he.hand, he.lost, he.spare]).toEqual([[], [], []])
    expect(new Set(he.tarots.map(({ id }) => id)).size).toBe(he.tarots.length)
    for (const { id, perks } of he.tarots) for (const [slot, perk] of perks.entries()) if (perk) expect(fits(perk.id, id, slot) && perk.ranks.every((rank) => ranksFor(perk.id).includes(rank))).toBe(true)
    // No rank has two perks, or the rules would not know which one counts.
    const ranks = attached(he).flatMap(({ ranks }) => ranks)
    if (!he.tarots.some(({ id }) => id === 'lovers')) expect(new Set(ranks).size).toBe(ranks.length)
  }
  it('comes for one of three in turn, as strong as they are, and none of his cards stay with anybody', { timeout: 60_000 }, () => {
    const seen = { rounds: 0, perks: 0, tarots: 0, won: 0 }
    for (let seed = 1; seed <= 40; seed++) {
      let round = 0
      let faced: number[] = []
      let before: TournamentState | null = null
      const end = playBotTournament(3, seed * 104729, (state) => {
        for (const seat of [0, 1, 2]) {
          const mine = duelOf(state, seat)
          const { deck, hand, lanes, lost } = mine ? mine.duel.game.players[mine.me] : state.entrants[seat].player
          if (![...deck, ...hand, ...lanes, ...lost].every((held) => !held || held.key.startsWith(`${seat}-`))) throw new Error(`Seed ${seed}: seat ${seat} has a card that is not theirs`)
        }
        if (state.round === round) return void (before = state)
        round = state.round
        const alive = tournament.viewFor(state, 0).rows.filter(({ cards }) => cards > 0).length
        const his = state.duels.filter(({ seats }) => seats.includes(3))
        expect(his).toHaveLength(alive === 3 ? 1 : 0)
        if (before) {
          if (before.duels.find(({ seats }) => seats.includes(3))?.end?.game.winner === 1) seen.won++
        }
        if (his.length === 0) return
        const [{ seats, game }] = his
        faced.push(seats[0])
        seen.rounds++
        sameStrength(game.players[1], game.players[0])
        seen.tarots = Math.max(seen.tarots, game.players[1].tarots.length)
        seen.perks = Math.max(seen.perks, attached(game.players[1]).length)
      }, CARDS_ONLY)
      // Everyone once in three rounds, and so nobody twice in a row.
      for (let i = 0; i + 3 <= faced.length; i += 3) expect(new Set(faced.slice(i, i + 3)).size).toBe(3)
      for (let i = 1; i < faced.length; i++) expect(faced[i]).not.toBe(faced[i - 1])
      expect(end.champion).not.toBe(3)
    }
    expect(seen.rounds).toBeGreaterThan(100)
    expect(seen.tarots).toBeGreaterThan(1)
    expect(seen.perks).toBeGreaterThan(3)
    expect(seen.won).toBeGreaterThan(10)
  })
})

it('whole tournaments between computer players all finish, and nothing is wrong on the way', { timeout: 60_000 }, () => {
  const seen = { champions: new Set<number | null>(), outEarly: 0 }
  for (let seed = 1; seed <= 60; seed++) {
    const players = 3 + (seed % 6)
    let round = 0
    const end = playBotTournament(players, seed * 7919, (state) => {
      for (const [seat, { player }] of state.entrants.entries()) {
        const mine = duelOf(state, seat)
        const now = mine ? mine.duel.game.players[mine.me] : player
        const cards = [...now.deck, ...now.hand, ...now.lanes, ...now.lost].filter((held) => held !== null)
        if (cards.length !== NORMAL.deck || new Set(cards.map(({ key }) => key)).size !== NORMAL.deck) throw new Error(`Seed ${seed}: player ${seat} has ${cards.length} cards`)
      }
      if (state.round === round) return
      round = state.round
      const inPlay = state.duels.flatMap(({ seats }) => seats)
      const rows = tournament.viewFor(state, 0).rows
      // Everyone with cards is in a round, and nobody else is.
      expect(inPlay.filter((seat) => seat < players).sort()).toEqual(rows.flatMap(({ cards }, seat) => (cards > 0 ? [seat] : [])))
      expect(Math.max(...rows.map(({ tarots }) => tarots.length))).toBeLessThanOrEqual(NORMAL.most)
      if (state.duels.length === 1) seen.outEarly++
      if (seed <= 6) expect(JSON.parse(JSON.stringify(state))).toEqual(state)
    }, CARDS_ONLY)
    seen.champions.add(end.champion)
    const left = tournament.viewFor(end, 0).rows.flatMap(({ cards }, seat) => (cards > 0 ? [seat] : []))
    expect(left).toEqual(end.champion === null ? [] : [end.champion])
  }
  expect([...seen.champions].filter((seat) => seat !== null).length).toBeGreaterThan(5)
  expect(seen.outEarly).toBeGreaterThan(0)
})
