import { it } from 'vitest'
import { checkGames } from './wholeGames'

// 1,000 games in four parts, which run at the same time.
it('bot-only games 251 to 500 all finish, without a mistake', () => checkGames(251, 501), 240_000)
