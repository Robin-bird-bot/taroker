import { expect, it } from 'vitest'
import { playBotGame } from '../games/taroker/bots'
import { taroker } from '../games/taroker/rules'
import type { TarokerState } from '../games/taroker/state'
import { playBotGame as playWarot } from '../games/warot/bots'
import { createGame, warot } from '../games/warot/rules'
import { CARDS_ONLY } from '../games/warot/settings'
import type { WarotState } from '../games/warot/state'
import { tournament } from '../games/warot/tournament'
import { playBotTournament } from '../games/warot/tournamentBots'
import { markHands, marksIn, markTaroker, markTournament, markWarot } from './secrets.testing'

/** In a single game there may be nothing of some kind. */
const GAMES = [4, 5, 6, 7, 8, 9]

// If these found nothing, neither would the big ones.
it('the marks are found when somebody sees the cards of another seat', { timeout: 60_000 }, () => {
  const found = new Set<string>()
  playBotGame(3, 4, undefined, (state: TarokerState) => {
    for (const version of [markTaroker(state, 1), markHands(state, 1)]) for (const mark of marksIn(JSON.stringify(taroker.viewFor(version, 0)))) found.add(mark)
  })
  expect([...found]).toEqual(expect.arrayContaining(['hand', 'discards', 'log own', 'name']))
  const inWarot = new Set<string>()
  for (const seed of GAMES) playWarot(seed, (state: WarotState) => marksIn(JSON.stringify(warot.viewFor(markWarot(state, 1), 0))).forEach((mark) => inWarot.add(mark)), createGame(['One', 'Two'], seed, CARDS_ONLY))
  expect([...inWarot]).toEqual(expect.arrayContaining(['hand', 'lane', 'log draw', 'log play']))
  // Once by the other one in the same round, and once by somebody who is not in it.
  for (const [spy, marks] of [[1, ['hand', 'lane']], [2, ['bench hand', 'bench lane', 'log', 'option']]] as const) {
    const inTournament = new Set<string>()
    for (const seed of GAMES) playBotTournament(4, seed, (state) => marksIn(JSON.stringify(tournament.viewFor(markTournament(state, spy), 0))).forEach((mark) => inTournament.add(mark)), CARDS_ONLY)
    expect([...inTournament]).toEqual(expect.arrayContaining([...marks]))
  }
})
