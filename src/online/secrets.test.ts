import { expect, it } from 'vitest'
import { playBotGame } from '../games/taroker/bots'
import { taroker } from '../games/taroker/rules'
import type { TarokerState } from '../games/taroker/state'
import { playBotGame as playWarot } from '../games/warot/bots'
import { warot } from '../games/warot/rules'
import type { WarotState } from '../games/warot/state'
import { markHands, marksIn, markTaroker, markWarot } from './secrets.testing'

// If these found nothing, neither would the big ones.
it('the marks are found when somebody sees the cards of another seat', () => {
  const found = new Set<string>()
  playBotGame(3, 4, undefined, (state: TarokerState) => {
    for (const version of [markTaroker(state, 1), markHands(state, 1)]) for (const mark of marksIn(JSON.stringify(taroker.viewFor(version, 0)))) found.add(mark)
  })
  expect([...found]).toEqual(expect.arrayContaining(['hand', 'discards', 'log own', 'name']))
  const inWarot = new Set<string>()
  playWarot(4, (state: WarotState) => marksIn(JSON.stringify(warot.viewFor(markWarot(state, 1), 0))).forEach((mark) => inWarot.add(mark)))
  expect([...inWarot]).toEqual(expect.arrayContaining(['hand', 'lane', 'log draw', 'log play']))
})
