import { describe, expect, it } from 'vitest'
import { goodsOf } from './goods'
import { checkItemGames, checkItemTournaments, SOME } from './itemGames'

/** Some of it switched off, or other numbers, in the settings of a table. */
const OFF = {
  'no empty slots': { sblank: 0, slots: 1 },
  'small decks': { deck: 10 },
  'much of everything': { deck: 54, hand: 10, mana: 8, g0: 8, gw: 8, gl: 8, wstart: 3, wper: 4, lots: 6, turn: 3, fake: 4, spl: 3 },
}

describe.each(Object.entries(OFF))('with %s', (_, settings) => {
  it('games and tournaments all end', () => {
    for (const { players } of checkItemGames(1, 1 + SOME, settings)) {
      for (const player of players) {
        const { gems, tomes, items } = goodsOf(player)
        if ('auc' in settings) expect(gems).toEqual([])
        if ('spell' in settings) expect(tomes).toEqual([])
        if ('field' in settings) expect(items).toEqual([])
      }
    }
    for (const players of [3, 8]) checkItemTournaments(players, 1, 1 + Math.ceil(SOME / 4), settings)
  }, 600_000)
})
