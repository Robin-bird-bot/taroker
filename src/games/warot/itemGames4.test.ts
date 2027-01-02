import { it } from 'vitest'
import { checkItemGames } from './itemGames'

it('games 751 to 1000 with everything in them all end, and nothing appears or disappears', () => void checkItemGames(751, 1001), 300_000)
