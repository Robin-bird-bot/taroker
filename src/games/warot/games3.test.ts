import { it } from 'vitest'
import { checkGames } from './wholeGames'

// 1,000 games in four parts, which run at the same time.
it('bot-only games 501 to 750 all finish, without a mistake', () => checkGames(501, 751), 240_000)
