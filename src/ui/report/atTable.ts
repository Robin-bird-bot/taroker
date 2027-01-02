import { useEffect, useEffectEvent } from 'react'
import type { KeptMove } from '../../online/history'
import type { Moment, Report } from '../../online/reports'
import { askMoves, seatHere } from '../online'
import { routeAt } from '../router'
import { lastMoves as lastInTaroker, momentNow as momentInTaroker } from '../taroker/store'
import { lastMoves as lastInWarot, momentNow as momentInWarot } from '../warot/store'
import { isTournamentOpen, lastMoves as lastInTournament, momentNow as momentInTournament } from '../warot/tournament/store'

/*
 * What a report takes along from the game on the screen. Alone everything is on this device. At a table with others the server
 * looks it up, because nobody here knows what the others hold.
 */

/** A move of a computer player in words. */
export interface ToldMove {
  id: number
  name: string
  color: string
  text: string
}
type Tell = (moves: KeptMove[]) => ToldMove[]
let tell: Tell | null = null
/** A table says what the last moves of its computer players were, in words. */
export function useTelling(how: Tell) {
  const now = useEffectEvent(how)
  useEffect(() => {
    const mine: Tell = (moves) => now(moves)
    tell = mine
    return () => void (tell === mine && (tell = null))
  }, [])
}

/** The stores of the game that is being played alone, if one is. */
function alone(): { last(): KeptMove[]; moment(move: number | null): Moment | null } | null {
  const at = routeAt(location)
  if (at.screen !== 'play' || at.setup) return null
  if (at.game === 'taroker') return { last: lastInTaroker, moment: momentInTaroker }
  return isTournamentOpen() ? { last: lastInTournament, moment: momentInTournament } : { last: lastInWarot, moment: momentInWarot }
}

/** Looks up what the computer players did last, and calls back with it. A room has to be asked first. */
export function askForMoves(then: (moves: ToldMove[]) => void) {
  const words = (moves: KeptMove[]) => then(tell ? tell(moves) : [])
  if (!tell) then([])
  else if (!askMoves(words)) words(alone()?.last() ?? [])
}
/** What belongs to a report from here: the game itself, or where the server finds it. */
export function takeAlong(move: number | null): Pick<Report, 'moment' | 'table'> {
  const seat = seatHere()
  return seat ? { moment: null, table: { ...seat, move } } : { moment: alone()?.moment(move) ?? null, table: null }
}
