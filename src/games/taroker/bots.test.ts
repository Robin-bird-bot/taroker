import { describe, expect, it } from 'vitest'
import type { PlayingCard, Rank } from '../../engine/cards'
import { chooseMove, playBotGame } from './bots'
import { createGame, taroker, WINS_NEEDED } from './rules'

describe('bots', () => {
  const stateWith = (hand: PlayingCard[], discardsLeft = 0) => {
    const state = createGame(['A', 'B'], 1)
    const players = state.players.map((player, seat) => (seat === state.turn ? { ...player, hand, discardsLeft } : player))
    return { ...state, players }
  }
  const withHand = (hand: PlayingCard[], discardsLeft: number) => {
    const state = stateWith(hand, discardsLeft)
    return taroker.viewFor(state, state.turn)
  }
  const mixed = (ranks: Rank[]): PlayingCard[] =>
    ranks.map((rank, i) => ({ rank, suit: (['cups', 'swords', 'wands', 'pentagrams'] as const)[i % 4] }))

  it('play a good hand', () => {
    const move = chooseMove(withHand(mixed(['Q', 'Q', 'Q', '9', '9', '3', '2']), 2))
    expect(move).toMatchObject({ type: 'play' })
    expect(move.type === 'play' && move.cards).toHaveLength(5)
  })
  it('take the best hand when a Joker allows more than one', () => {
    const twos: PlayingCard[] = [...mixed(['2', '2']), { joker: 1 }, { joker: 2 }]
    const move = chooseMove(withHand(twos, 0))
    const result = taroker.applyAction(stateWith(twos), move)
    expect(result.ok && result.state.log.at(-1)).toMatchObject({ hand: { hand: 'two-pair', total: 24 } })
  })
  it('discard a poor one but keep the pair', () => {
    const move = chooseMove(withHand(mixed(['4', '4', '9', '7', 'J', 'K', '2']), 2))
    expect(move).toMatchObject({ type: 'discard' })
    expect(move.type === 'discard' && move.cards).not.toContain('cups-4')
    expect(move.type === 'discard' && move.cards).not.toContain('swords-4')
  })
  it('play the best they have when no discards are left', () => {
    expect(chooseMove(withHand(mixed(['4', '4', '9', '7', 'J', 'K', '2']), 0))).toMatchObject({ type: 'play' })
  })
})

describe('1,000 bot-only games', () => {
  it.each([[2, 334], [3, 333], [4, 333]])('%i players: all %i games finish with one winner', (seats, games) => {
    for (let seed = 1; seed <= games; seed++) {
      const game = playBotGame(seats, seed * 7919)
      expect(game.phase).toBe('gameOver')
      expect(game.players[game.champion!].wins).toBe(WINS_NEEDED)
    }
  }, 60_000)
})
