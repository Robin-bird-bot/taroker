import { describe, expect, it } from 'vitest'
import { cardId, isJoker, type PlayingCard, type Rank } from '../../engine/cards'
import { chooseMove } from './bots'
import type { HandId } from './hands'
import { createGame, discardAction, playAction, taroker } from './rules'
import type { TarokerState } from './state'
import { act, refusal, start, throughAltar } from './testing'

/** Plays one High Card of a set rank for whoever's turn it is, fetching it from their draw pile if needed. */
const playHigh = (state: TarokerState, rank: Rank) => {
  const seat = state.turn
  const { hand, draw } = state.players[seat]
  const isRank = (card: PlayingCard) => !isJoker(card) && card.rank === rank
  let card = hand.find(isRank)
  if (!card) {
    card = draw.find(isRank)!
    const swapped = { hand: [card, ...hand.slice(1)], draw: draw.map((other) => (other === card ? hand[0] : other)) }
    state = { ...state, players: state.players.map((player, i) => (i === seat ? { ...player, ...swapped } : player)) }
  }
  return act(state, playAction(seat, [card]))
}
/** Plays out a round of High Cards. Each player uses their own rank every time. */
const playRound = (before: TarokerState, ranks: Rank[]) => {
  let state = throughAltar(before)
  while (state.phase === 'playing') state = playHigh(state, ranks[state.turn])
  return state
}
const withWins = (state: TarokerState, wins: number[]): TarokerState => ({
  ...state,
  players: state.players.map((player, i) => ({ ...player, wins: wins[i], constellations: Array(wins[i]).fill('leo') })),
})

describe('starting a game', () => {
  it.each([2, 3, 4])('deals 7 of 54 cards to each of %i players', (seats) => {
    const state = start(seats)
    expect(state.players).toHaveLength(seats)
    for (const player of state.players) {
      expect(player.hand).toHaveLength(7)
      expect(new Set([...player.hand, ...player.draw].map(cardId)).size).toBe(54)
      expect([player.handsLeft, player.discardsLeft, player.wins]).toEqual([3, 2, 0])
    }
    expect(state.turn).toBe(state.dealer)
  })
  it('picks the first dealer at random', () => {
    expect(new Set(Array.from({ length: 40 }, (_, seed) => start(4, seed * 101).dealer)).size).toBe(4)
  })
  it('refuses 1 or 5 players', () => {
    expect(() => createGame(['A'], 1)).toThrow()
    expect(() => createGame(['A', 'B', 'C', 'D', 'E'], 1)).toThrow()
  })
})

describe('a turn', () => {
  it('is one hand, then a redraw to 7, then play passes left', () => {
    const state = start()
    const seat = state.turn
    const after = act(state, playAction(seat, [state.players[seat].hand[0]]))
    expect(after.players[seat].hand).toHaveLength(7)
    expect([after.players[seat].handsLeft, after.players[seat].discardsLeft]).toEqual([2, 2])
    expect(after.turn).toBe((seat + 1) % 3)
  })
  it('or one discard of any size, which does not use up a hand', () => {
    const state = start()
    const { hand } = state.players[state.turn]
    const after = act(state, discardAction(state.turn, hand))
    const player = after.players[state.turn]
    expect([player.handsLeft, player.discardsLeft, player.hand.length]).toEqual([3, 1, 7])
    expect(player.hand.map(cardId).some((id) => hand.map(cardId).includes(id))).toBe(false)
  })
  it.each([
    [1, 1],
    [5, 5],
    [1, 7],
    [7, 1],
  ])('gives exactly 2 discard turns a round: %i cards and then %i cards use one each', (first, second) => {
    let state = start(4)
    const seat = state.turn
    const others = [1, 2, 3].map((by) => (seat + by) % 4)
    for (const [i, count] of [first, second].entries()) {
      state = act(state, discardAction(seat, state.players[seat].hand.slice(0, count)))
      expect(state.players[seat]).toMatchObject({ discardsLeft: 1 - i, handsLeft: 3 })
      expect(others.map((other) => state.players[other].discardsLeft)).toEqual([2, 2, 2])
      while (state.turn !== seat) state = playHigh(state, '3')
    }
    expect(state.players[seat].discards).toHaveLength(first + second)
    expect(refusal(state, discardAction(seat, [state.players[seat].hand[0]]))).toMatch(/no discards left/)
    const next = act(playRound(state, ['2', '2', '2', '2']), { type: 'nextRound' })
    expect(next.players.map((player) => [player.discardsLeft, player.discards.length])).toEqual(Array(4).fill([2, 0]))
  })
  it('cannot be a third discard', () => {
    let state = start(2)
    const seat = state.turn
    for (let i = 0; i < 4; i++) state = act(state, discardAction(state.turn, [state.players[state.turn].hand[0]]))
    expect(state.turn).toBe(seat)
    expect(refusal(state, discardAction(seat, [state.players[seat].hand[0]]))).toMatch(/no discards left/)
  })
  it('is refused when it breaks a rule, and nothing changes', () => {
    const state = start()
    const before = JSON.stringify(state)
    const { turn } = state
    const { hand, draw } = state.players[turn]
    const other = (turn + 1) % 3
    expect(refusal(state, playAction(other, [state.players[other].hand[0]]))).toMatch(/not your turn/)
    expect(refusal(state, playAction(turn, [draw[0]]))).toMatch(/not in your hand/)
    expect(refusal(state, { type: 'play', seat: turn, cards: [cardId(hand[0]), cardId(hand[0])] })).toMatch(/not in your hand/)
    expect(refusal(state, playAction(turn, []))).toMatch(/at least one/)
    expect(refusal(state, playAction(turn, hand))).toMatch(/not a hand/)
    expect(refusal(state, { type: 'nextRound' })).toMatch(/not finished/)
    expect(JSON.stringify(state)).toBe(before)
  })
})

describe('choosing between hands', () => {
  const twos: PlayingCard[] = [{ suit: 'cups', rank: '2' }, { suit: 'swords', rank: '2' }, { joker: 1 }, { joker: 2 }]
  const holding = (cards: PlayingCard[]) => {
    const state = start()
    const players = state.players.map((player, seat) => (seat === state.turn ? { ...player, hand: cards } : player))
    return { ...state, players }
  }
  const played = (as?: HandId) => {
    const state = holding(twos)
    return taroker.viewFor(act(state, playAction(state.turn, twos, as)), 0).players[state.turn].played[0]
  }
  it('plays the best one unless told otherwise', () => {
    expect(played()).toMatchObject({ hand: 'two-pair', total: 24 })
    expect(played('two-pair')).toMatchObject({ hand: 'two-pair', total: 24 })
  })
  it('plays the one the player chose', () => {
    expect(played('four-of-a-kind')).toMatchObject({ hand: 'four-of-a-kind', total: 18 })
  })
  it('refuses a hand the cards cannot make', () => {
    const state = holding(twos)
    expect(refusal(state, playAction(state.turn, twos, 'flush'))).toMatch(/cannot make that hand/)
    expect(refusal(state, playAction(state.turn, twos, 'nonsense' as HandId))).toMatch(/cannot make that hand/)
  })
})

describe('a round', () => {
  it('ends after every third hand, even if some players discarded and finish later', () => {
    let state = start(3)
    const first = state.turn
    state = act(state, discardAction(first, [state.players[first].hand[0]]))
    while (state.players.some((player, seat) => seat !== first && player.handsLeft > 0)) state = playHigh(state, '2')
    expect(state.phase).toBe('playing')
    expect(state.turn).toBe(first) // the others are done, so the last hands follow each other
    state = playHigh(state, '3')
    expect(state.phase).toBe('roundEnd')
    expect(state.players.map((player) => player.played.length)).toEqual([3, 3, 3])
  })
  it('goes to the highest total', () => {
    const state = playRound(start(3), ['5', '9', '7'])
    expect(state.winners).toEqual([1])
    expect(state.players.map((player) => player.wins)).toEqual([0, 1, 0])
  })
  it.each([
    [['9', '9', '7'], [1, 1, 0]],
    [['9', '9', '9'], [1, 1, 1]],
    [['J', 'A', '2'], [1, 1, 0]], // a Jack and an Ace are both 11
  ] as [Rank[], number[]][])('counts for every tied player: %j', (ranks, wins) => {
    expect(playRound(start(3), ranks).players.map((player) => player.wins)).toEqual(wins)
  })
  it('then moves the deal left and shuffles every card back in', () => {
    const ended = playRound(start(3), ['5', '9', '7'])
    const next = act(ended, { type: 'nextRound' })
    expect(next.dealer).toBe((ended.dealer + 1) % 3)
    expect([next.turn, next.round]).toEqual([next.dealer, ended.round + 1])
    for (const player of next.players) {
      expect(player.hand.length + player.draw.length).toBe(54)
      expect([player.handsLeft, player.discardsLeft, player.played.length]).toEqual([3, 2, 0])
    }
  })
})

describe('winning', () => {
  it('takes 3 rounds', () => {
    const state = playRound(withWins(start(3), [2, 2, 0]), ['5', '9', '7'])
    expect([state.phase, state.champions]).toEqual(['gameOver', [1]])
    expect(refusal(state, { type: 'nextRound' })).toMatch(/over/)
  })
  it('is not a tie when the other tied player has fewer than 3', () => {
    const state = playRound(withWins(start(3), [2, 1, 0]), ['9', '9', '7'])
    expect([state.phase, state.champions]).toEqual(['gameOver', [0]])
    expect(state.winners).toEqual([0, 1])
  })
  it.each([2, 3, 4])('needs one more hand when %i players reach 3 together', (seats) => {
    const ranks = ['9', '9', '9', '9'] as Rank[]
    const tied = playRound(withWins(start(seats), [2, 2, 2, 2]), ranks)
    expect(tied.phase).toBe('roundEnd')
    expect(taroker.viewFor(tied, 0).tiebreakNext).toBe(true)

    let extra = act(tied, { type: 'nextRound' })
    expect([extra.tiebreak, extra.inRound.length]).toEqual([1, seats])
    for (const player of extra.players) expect([player.handsLeft, player.discardsLeft, player.hand.length]).toEqual([1, 0, 7])
    // Still tied, so everyone goes again.
    extra = act(playRound(extra, ranks), { type: 'nextRound' })
    expect([extra.tiebreak, extra.inRound.length]).toEqual([2, seats])

    const kept = extra.players.map(({ constellations }) => constellations.length)
    const done = playRound(extra, ['9', 'K', '9', '9'])
    expect([done.phase, done.champions]).toEqual(['gameOver', [1]])
    expect(done.players.map((player) => player.wins)).toEqual(Array(seats).fill(3))
    // Two ties gave nobody anything. The one who wins in the end keeps the Constellation it was decided under.
    expect(kept).toEqual(tied.players.map(({ constellations }) => constellations.length))
    expect(done.players.map(({ constellations }) => constellations.length)).toEqual(kept.map((count, seat) => count + (seat === 1 ? 1 : 0)))
    expect(done.players[1].constellations.at(-1)).toBe(extra.constellation)
  })
  it('leaves everyone else out of the tiebreak, and drops whoever falls behind in it', () => {
    const tied = playRound(withWins(start(4), [2, 2, 0, 2]), ['9', '9', '3', '9'])
    let extra = act(tied, { type: 'nextRound' })
    expect(extra.inRound).toEqual([0, 1, 3])
    expect(extra.players[2].hand).toEqual([])
    extra = playRound(extra, ['8', '4', '2', '8'])
    expect(extra.phase).toBe('roundEnd')
    extra = act(extra, { type: 'nextRound' })
    expect(extra.inRound).toEqual([0, 3])
    expect(playRound(extra, ['5', '2', '2', '6']).champions).toEqual([3])
  })
})

describe('the state', () => {
  it('survives being saved as text, and plays on identically', () => {
    let kept = start(4, 77)
    let saved = kept
    for (let i = 0; i < 60 && kept.phase !== 'gameOver'; i++) {
      const [seat] = taroker.waitingFor(kept)
      const action = seat === undefined ? ({ type: 'nextRound' } as const) : chooseMove(taroker.viewFor(kept, seat))
      kept = act(kept, action)
      saved = act(JSON.parse(JSON.stringify(saved)), action)
    }
    expect(saved).toEqual(kept)
  })
})

describe('what a player can see', () => {
  it('leaves out other hands, every deck, discarded cards and the seed', () => {
    let state = start(3)
    const thrown = state.players[state.turn].hand.slice(0, 3)
    const thrower = state.turn
    state = act(state, discardAction(thrower, thrown))
    const you = (thrower + 1) % 3
    const view = taroker.viewFor(state, you)
    expect(view.hand).toEqual(state.players[you].hand)
    expect(Object.keys(view.players[0]).sort()).toEqual([
      'active', 'aside', 'burdens', 'cardsInHand', 'cardsToDraw', 'constellations', 'discardsLeft', 'gains', 'handsLeft', 'isChoosing', 'lastTurn', 'name', 'owed', 'played', 'ritualsInHand',
      'score', 'sky', 'tarotsInHand', 'turns', 'wins',
    ])
    expect([view.players[you].cardsToDraw, view.discards]).toEqual([47, []])
    expect(view).not.toHaveProperty('seed')
    expect(view).not.toHaveProperty('veiled')
    expect(view.log.slice(1)).toEqual([{ type: 'discard', round: 3, seat: thrower, count: 3 }])
    // Changing everything hidden changes nothing the player sees.
    const other = {
      ...state,
      seed: 1,
      players: state.players.map((player, seat) => (seat === you ? { ...player, draw: [...player.draw].reverse(), tarotDeck: [...player.tarotDeck].reverse() } : { ...player, hand: player.draw.slice(0, 7), draw: [...player.draw].reverse(), discards: [], tarots: player.tarotDeck.slice(0, 3), tarotDeck: [] })),
    }
    expect(taroker.viewFor(other, you)).toEqual(view)
  })
  it('shows you your own discard pile and how many cards are left to draw, never which', () => {
    let state = start(3)
    const seat = state.turn
    const thrown = state.players[seat].hand.slice(0, 5)
    state = act(state, discardAction(seat, thrown))
    const view = taroker.viewFor(state, seat)
    expect(view.discards).toEqual(thrown)
    expect(view.players[seat].cardsToDraw).toBe(42)
    const text = JSON.stringify(view)
    const seen = [...view.hand, ...view.discards].map((card) => JSON.stringify(card))
    for (const card of state.players[seat].draw) {
      expect(seen).not.toContain(JSON.stringify(card))
      expect(text).not.toContain(JSON.stringify(card))
    }
    for (const other of [1, 2]) expect(taroker.viewFor(state, (seat + other) % 3).discards).toEqual([])
  })
  it('puts every card back for the next round, played or discarded', () => {
    let state = start(2)
    for (let i = 0; i < 3; i++) state = act(state, discardAction(state.turn, state.players[state.turn].hand.slice(0, 4)))
    state = act(playRound(state, ['5', '9']), { type: 'nextRound' })
    for (const player of state.players) expect(new Set([...player.hand, ...player.draw].map(cardId)).size).toBe(54)
  })
})
