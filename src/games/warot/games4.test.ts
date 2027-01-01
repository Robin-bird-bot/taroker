import { it } from 'vitest'
import { checkGames } from './wholeGames'

// 1,000 games in four parts, which run at the same time.
it('bot-only games 751 to 1000 all finish, without a mistake', () => checkGames(751, 1001), 240_000)
