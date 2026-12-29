import { describe, expect, it } from 'vitest'
import type { Seat } from '../../engine/turns'
import { chooseMove, playBotGame } from './bots'
import { CONSTELLATION_IDS } from './constellations'
import { discardAction, playAction, type TarokerAction } from './rules'
import { RITUAL_IDS, RITUALS } from './rituals'
import type { TarokerState } from './state'
import { act, altarStart, altarWith, anySettings, cards, hold, missing, start, throughAltar, wholeRound } from './testing'
import { whenTimeIsUp } from './timeUp'

const mine = (state: TarokerState) => state.turn
const played = (action: TarokerAction | null) => (action?.type === 'play' ? action.cards.length : null)

describe('when the time is up', () => {
  it('plays the hand that was picked', () => {
    const state = hold(throughAltar(start()), 0, '9p 9c Ks Kw 3p 4c 6s')
    const ready = { ...state, turn: 0 }
    const wanted = playAction(0, cards('9p 9c'), 'pair')
    expect(whenTimeIsUp(ready, 0, wanted)).toEqual(wanted)
  })
  it('plays the best single card when nothing was picked, or no hand', () => {
    const state = { ...hold(throughAltar(start()), 0, '9p 9c Ks Kw 3p 4c 6s'), turn: 0 }
    for (const wanted of [null, playAction(0, cards('9p Ks 3p')), discardAction(0, cards('3p'))]) {
      const action = whenTimeIsUp(state, 0, wanted)
      expect(played(action)).toBe(1)
      expect(action).toMatchObject({ cards: [expect.stringMatching(/K/)], as: 'high-card' })
    }
  })
  it('lets go of a free second hand, and plays one that has to be played', () => {
    const state = { ...hold(throughAltar(start()), 0, '9p 9c Ks Kw 3p 4c 6s'), turn: 0 }
    const twice = { ...state, soFar: { ...state.soFar, hands: 1 } }
    expect(whenTimeIsUp({ ...twice, soFar: { ...twice.soFar, double: true } }, 0)).toEqual({ type: 'done', seat: 0 })
    const two = RITUAL_IDS.find((id) => RITUALS[id].handsPerTurn === 2)!
    const forced = { ...twice, players: twice.players.map((player, i) => (i ? player : { ...player, active: [{ id: two }] })) }
    expect(whenTimeIsUp(forced, 0)).toMatchObject({ type: 'play', cards: [expect.any(String)] })
  })
  it('goes on from the altar with what lies there', () => {
    const state = act(altarWith([85, 75]), { type: 'place', seat: 0, ritual: 85 })
    expect(whenTimeIsUp(state, 0)).toEqual({ type: 'begin', seat: 0 })
    expect(throughAltar(act(state, whenTimeIsUp(state, 0)!)).players[0].active.map(({ id }) => id)).toEqual([85])
  })
  it('does nothing for somebody who is not waited for', () => {
    const state = throughAltar(start())
    expect(whenTimeIsUp(state, (mine(state) + 1) % state.players.length)).toBe(null)
    // Choosing themes has no timer.
    expect(whenTimeIsUp({ ...state, phase: 'themes' }, 0)).toBe(null)
  })
  it.each(CONSTELLATION_IDS)('ends the round under %s when nobody ever does anything', (sky) => {
    for (const seed of [3, 4]) {
      const end = wholeRound(altarStart(seed, seed * 7919, sky), (state, seat) => whenTimeIsUp(state, seat)!)
      expect(end.phase).not.toBe('playing')
      expect(missing(end)).toBeNull()
    }
  })
  /** Bots play, but somebody never does anything until their time is up. */
  const withSleeper = (seats: number, seed: number, sleeps: (seat: Seat, step: number) => boolean, settings = anySettings(seed)) => {
    const asked = new Set<string>()
    let state: TarokerState | null = null
    let step = 0
    playBotGame(seats, seed, (view) => {
      step++
      if (!sleeps(view.you, step) || view.phase === 'themes') return chooseMove(view)
      const action = whenTimeIsUp(state!, view.you)
      expect(action).not.toBe(null)
      if (view.pending) asked.add(view.pending.type === 'pick' ? `${view.pending.tarot ?? view.pending.ritual} ${view.pending.type}` : view.pending.type)
      return action!
    }, (now) => void (state = now), undefined, { ...settings, wins: Math.min(3, settings.wins) })
    return asked
  }
  it.each([1, 2, 3])('never leaves a game stuck, part %i', (part) => {
    const asked = new Set<string>()
    for (let seed = part * 1000; seed < part * 1000 + 6; seed++) {
      // Somebody who has gone altogether, and somebody who is slow now and then, also in the middle of a turn.
      withSleeper(2 + (seed % 3), seed, (seat) => seat === 0).forEach((each) => asked.add(each))
      withSleeper(2 + (seed % 3), seed, (_, step) => step % 3 === 0).forEach((each) => asked.add(each))
    }
    expect(asked.size).toBeGreaterThan(2)
  }, 60_000)
})
