import { describe, expect, it } from 'vitest'
import { goodsOf } from './goods'
import { checkItemGames, checkItemTournaments, SOME } from './itemGames'

/** Some of it switched off, or other numbers, in the settings of a table. */
const OFF = {
  'nothing at all, not even Tarots and perks': { auc: 0, spell: 0, field: 0, tar: 0, perk: 0 },
  'no Tarots': { tar: 0 },
  'no perks': { perk: 0 },
  'no spoils and no false bids': { spo: 0, fake: 0 },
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
