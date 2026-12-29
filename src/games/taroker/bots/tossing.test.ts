import { describe, expect, it } from 'vitest'
import { chooseMove } from '.'
import { isJoker } from '../../../engine/cards'
import type { ConstellationId } from '../constellations'
import { taroker } from '../rules'
import { withPlayer, type Player, type TarokerState } from '../state'
import { act, altarStart, hold, missing, start, table, wholeRound } from '../testing'
import { SKY_SENSE } from './skies'

/* What bots throw away before they play, and when they hold on. */

const turn = (sky: ConstellationId, hand: string, change: Partial<Player> = {}): TarokerState =>
  withPlayer(hold({ ...start(2, 5, sky), turn: 0, dealer: 1 }, 0, hand), 0, () => change)
const move = (state: TarokerState) => chooseMove(taroker.viewFor(state, 0))
const thrown = (state: TarokerState) => {
  const action = move(state)
  return action.type === 'discard' ? action.cards : null
}

describe('bots that discard', () => {
  it('aim for what the Constellation wants', () => {
    // Three Kings are a fine start, unless two of them may not be played.
    const hand = 'Kc Kp Kw 9s 6s 4c 2s'
    const kings = ['pentagrams-K', 'wands-K']
    expect(thrown(turn('canis-major', hand)) ?? []).not.toEqual(expect.arrayContaining(kings))
    expect(thrown(turn('capricornus-ascended', hand))).toEqual(expect.arrayContaining(kings))
  })
  it('go on with a hand that is good already, but not with a poor one', () => {
    expect(thrown(turn('canis-major', 'Ac Ap Aw Ks Kc 4s 2s'))).toBeNull()
    expect(thrown(turn('canis-major', '2c 3p 5w 6s 8c 9s Jp'))).not.toBeNull()
  })
  it('think twice under Mars, where it costs half of what the cards are worth', () => {
    const cost = SKY_SENSE.mars!.tossCost!
    const view = taroker.viewFor(turn('mars', 'Kc Qp 9w 7s 5c 4s 2s'), 0)
    expect(cost(view, view.hand)).toBe((13 + 12 + 9 + 7 + 5 + 4 + 2) / 2)
  })
  it('use up their discards before the last hand under Supernova, so that the ten cards come', () => {
    const last = { handsLeft: 1, discardsLeft: 2, turns: 3 }
    expect(thrown(turn('supernova', 'Kc Kp Ks', last))).toHaveLength(1)
    expect(thrown(turn('canis-major', 'Kc Kp Ks', { ...last, discardsLeft: 0 }))).toBeNull()
  })
  it('play what comes closest to 60 with their last hand under Libra Rising', () => {
    const state = table(turn('libra-rising', 'Kc Kp Qs Qc 2s 3p 5p'), 0, 'Ac Ap Aw')
    const { score } = taroker.viewFor(state, 0).players[0]
    const now = withPlayer(state, 0, () => ({ handsLeft: 1, discardsLeft: 0 }))
    const totals = act(now, move(now))
    const after = taroker.viewFor(totals, 0).players[0].score
    // Two pair would be worth far more, and go far beyond.
    expect(score).toBeLessThan(60)
    expect(Math.abs(after - 60)).toBeLessThan(Math.abs(score + 54 - 60))
  })
  it('do not look at cards that nobody has shown them', () => {
    const state = turn('canis-major', '2c 3p 5w 6s 8c 9s Jp')
    const other = withPlayer(state, 0, ({ draw }) => ({ draw: [...draw].reverse() }))
    expect(move(other)).toEqual(move(state))
  })
  it('do not go on forever when a Death comes back to them every turn', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const ready = altarStart(2, seed * 31, 'crux-ascended')
      const state = { ...ready, players: ready.players.map((player) => ({ ...player, tarots: ['death' as const, ...player.tarots.filter((held) => held !== 'death')], tarotDeck: player.tarotDeck.filter((held) => held !== 'death') })) }
      expect(missing(state)).toBeNull()
      const end = wholeRound(state, (now, seat) => chooseMove(taroker.viewFor(now, seat)))
      expect(end.phase).not.toBe('playing')
      expect(Math.max(...end.players.map(({ turns }) => turns))).toBeLessThan(40)
    }
  })
  it('keep a Joker', () => {
    const state = turn('canis-major', '* 2c 4p 6w 8s 9c Jp')
    const cards = thrown(state) ?? []
    expect(state.players[0].hand.filter(isJoker).map(({ joker }) => `joker-${joker}`).some((key) => cards.includes(key))).toBe(false)
  })
})
