import { it } from 'vitest'
import { checkItemGames } from './itemGames'

it('games 251 to 500 with everything in them all end, and nothing appears or disappears', () => void checkItemGames(251, 501), 300_000)
