import { describe, it } from 'vitest'
import { checkItemTournaments, SOME } from './itemGames'

describe.each([3, 5])('tournaments of %i with gems, auctions, spells and War items', (players) => {
  it('all end, and nothing appears or disappears', () => checkItemTournaments(players, 1, 1 + SOME), 600_000)
})
