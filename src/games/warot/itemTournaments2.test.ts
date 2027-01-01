import { it } from 'vitest'
import { checkItemTournaments, SOME } from './itemGames'

it('tournaments of 8 with gems, auctions, spells and War items all end, and nothing appears or disappears', () => checkItemTournaments(8, 1, 1 + SOME), 600_000)
