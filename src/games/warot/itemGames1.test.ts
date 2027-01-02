import { expect, it } from 'vitest'
import { WAROT_SPELLS, WAROT_SPOILS, WAROT_WAR_ITEMS } from '../../data'
import { checkItemGames } from './itemGames'

// 1,000 games with everything switched on, in four parts that run at the same time.
it('games 1 to 250 with everything in them all end, and nothing appears or disappears', () => {
  const games = checkItemGames(1, 251)
  const used = new Set(games.flatMap(({ log }) => log.map((entry) => (entry.type === 'cast' ? entry.spell : entry.type === 'item' ? entry.item : entry.type === 'spoil' ? entry.spoil : entry.type))))
  // Every single thing is used in some of them.
  expect([...WAROT_SPELLS, ...WAROT_WAR_ITEMS, ...WAROT_SPOILS].map(({ id }) => id).filter((id) => !used.has(id))).toEqual([])
  expect(['lot', 'paid', 'unpacked', 'weather', 'felled', 'handed', 'morphed', 'cracked', 'banner'].filter((what) => !used.has(what))).toEqual([])
}, 300_000)
