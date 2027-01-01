import { useEffect, useRef } from 'react'
import { freePlaces } from '../../games/taroker/altar'
import { taroker } from '../../games/taroker/rules'
import type { TarokerState } from '../../games/taroker/state'
import { choosingTime } from '../table/think'
import { beginToThink, chooseRituals, YOU } from './store'

const AFTER = 1500

/** Everyone in the round is at their own altar, choosing Rituals. */
export const isChoosingTime = ({ phase, pending }: TarokerState) => phase === 'rituals' && !pending

/** For the Test panel: everyone else is ready before you, or only gets ready after you. Null is how it really goes. */
export type Pace = 'before' | 'after' | null
let pace: Pace = null
export const choosingPace = () => pace
export const setChoosingPace = (next: Pace) => void (pace = next)

/**
 * While Rituals are chosen, every computer player thinks by itself, at the same time as you, and takes its own time.
 * `isOn` stops the clock while cards are still dealt or something covers the table.
 */
export function useChoosingBots(state: TarokerState, isOn: boolean) {
  /** How long each of them still needs, in this round. */
  const left = useRef({ round: '', times: new Map<number, number>() })
  const round = `${state.round} ${state.tiebreak}`
  const seats = isChoosingTime(state) ? taroker.waitingFor(state).filter((seat) => seat !== YOU).join() : ''

  const isWaitedFor = state.players[YOU].choosing?.isReady !== false
  useEffect(() => {
    if (!isOn || !seats || (pace === 'after' && !isWaitedFor)) return
    if (left.current.round !== round) left.current = { round, times: new Map() }
    const { times } = left.current
    const began = performance.now()
    const timers = seats.split(',').map(Number).map((seat) => {
      const time = () => (pace === 'before' ? 0 : pace === 'after' ? AFTER + seat * AFTER : choosingTime(Math.max(0, freePlaces(taroker.viewFor(state, seat)))))
      if (!times.has(seat)) times.set(seat, time())
      beginToThink(seat)
      return window.setTimeout(() => chooseRituals(seat), times.get(seat))
    })
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer))
      for (const seat of seats.split(',').map(Number)) times.set(seat, Math.max(0, times.get(seat)! - (performance.now() - began)))
    }
    // Only who is still choosing matters, not what else changes in the meantime.
  }, [seats, round, isOn, isWaitedFor])
}
