import { describe, expect, it } from 'vitest'
import type { Rank } from '../../../engine/cards'
import { chooseMove } from '.'
import type { TableCard } from '../cards'
import { taroker } from '../rules'
import { withPlayer, type TarotId } from '../state'
import { act, hold, stack, start, table } from '../testing'

describe('bots', () => {
  const stateWith = (hand: TableCard[], discardsLeft = 0) => {
    const state = start(2, 1)
    const players = state.players.map((player, seat) => (seat === state.turn ? { ...player, hand, discardsLeft, tarots: [] } : player))
    return { ...state, players }
  }
  const withHand = (hand: TableCard[], discardsLeft: number) => {
    const state = stateWith(hand, discardsLeft)
    return taroker.viewFor(state, state.turn)
  }
  const mixed = (ranks: Rank[]): TableCard[] =>
    ranks.map((rank, i) => ({ rank, suit: (['cups', 'swords', 'wands', 'pentagrams'] as const)[i % 4] }))

  it('play a good hand', () => {
    const move = chooseMove(withHand(mixed(['Q', 'Q', 'Q', '9', '9', '3', '2']), 2))
    expect(move).toMatchObject({ type: 'play' })
    expect(move.type === 'play' && move.cards).toHaveLength(5)
  })
  it('take the best hand when a Joker allows more than one', () => {
    const twos: TableCard[] = [...mixed(['2', '2']), { joker: 1 }, { joker: 2 }]
    const move = chooseMove(withHand(twos, 0))
    const result = taroker.applyAction(stateWith(twos), move)
    expect(result.ok && result.state.log.at(-1)).toMatchObject({ hand: { hand: 'two-pair', total: 24 } })
  })
  it('discard a poor one but keep the pair', () => {
    const move = chooseMove(withHand(mixed(['10', '10', '9', '7', '3', '5', '2']), 2))
    expect(move).toMatchObject({ type: 'discard' })
    expect(move.type === 'discard' && move.cards).not.toContain('cups-10')
    expect(move.type === 'discard' && move.cards).not.toContain('swords-10')
  })
  it('play the best they have when no discards are left', () => {
    expect(chooseMove(withHand(mixed(['4', '4', '9', '7', 'J', 'K', '2']), 0))).toMatchObject({ type: 'play' })
  })
})

describe('bots and Tarots', () => {
  const turn = (hand: string, tarots: TarotId[] = []) => hold({ ...start(3), turn: 0 }, 0, hand, tarots)
  const move = (state: ReturnType<typeof turn>) => chooseMove(taroker.viewFor(state, 0))
  /** They have to play now. */
  const noDiscards = (state: ReturnType<typeof turn>) => withPlayer(state, 0, () => ({ discardsLeft: 0 }))

  it('add one that helps the hand they are playing', () => {
    expect(move(noDiscards(turn('Kw Kp Qw Qc 2s 3p 5p', ['star'])))).toMatchObject({ type: 'play', tarots: ['star'] })
  })
  it('keep one that would do next to nothing', () => {
    const played = move(noDiscards(turn('Kc Kp Qs Qc 2s 3p 5p', ['star'])))
    expect(played).toMatchObject({ type: 'play' })
    expect(played).not.toHaveProperty('tarots')
  })
  it('attack whoever is ahead', () => {
    let state = table(table(table(turn('Kc Kp Qs Qc 2s 3p 5p', ['judgement']), 0, '9c'), 1, '4p 4c'), 2, 'Ap Ac As 5p 5c')
    state = { ...state, players: state.players.map((player, i) => (i === 0 ? { ...player, handsLeft: 2 } : player)) }
    expect(move(state)).toMatchObject({ type: 'tarot', tarot: 'judgement', on: { seat: 2, hand: 0 } })
  })
  it('burn only face cards they do not need', () => {
    let state = table(turn('9c 9p 9s 4c 4p Kw 2w', ['devil']), 1, 'Ap Ac As 5p 5c')
    state = { ...state, players: state.players.map((player, i) => (i === 0 ? { ...player, handsLeft: 2 } : player)) }
    expect(move(state)).toMatchObject({ tarot: 'devil', cards: ['wands-K'] })
  })
  it('take the Constellation into account', () => {
    const kings = noDiscards(turn('Kc Kp 10s 9s 6s 4s 2s'))
    expect(move({ ...kings, constellation: 'sagittarius' })).toMatchObject({ type: 'play', cards: expect.arrayContaining(['swords-10', 'swords-2']) })
    expect(move({ ...kings, constellation: 'leo' })).toMatchObject({ type: 'play', cards: ['cups-K', 'pentagrams-K'] })
  })
  it('answer every kind of choice', () => {
    for (const tarot of ['magician', 'high-priestess', 'justice', 'sun', 'hanged-man'] as TarotId[]) {
      const state = act(stack(turn('Kc 4p 7s 2w', [tarot]), 0, '3c Kp 8w 5p'), { type: 'tarot', seat: 0, tarot, ...(tarot === 'hanged-man' && { at: 1 }) })
      const answer = move(state)
      expect(answer.type).toBe('choose')
      if (tarot === 'magician') expect(answer).toMatchObject({ cards: ['pentagrams-K'] })
      act(state, answer)
    }
  })
  it('never stop when their hand is empty', () => {
    expect(move(turn('', []))).toMatchObject({ type: 'discard', cards: [] })
  })
})
