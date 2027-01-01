import { it } from 'vitest'
import { checkItemGames } from './itemGames'

it('games 501 to 750 with everything in them all end, and nothing appears or disappears', () => void checkItemGames(501, 751), 120_000)
