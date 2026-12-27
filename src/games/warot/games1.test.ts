import { expect, it } from 'vitest'
import { playBotGame } from './bots'
import { checkGames } from './wholeGames'

// 1,000 games in four parts, which run at the same time.
it('bot-only games 1 to 250 all finish, without a mistake', () => checkGames(1, 251), 60_000)

it('the same seed gives the same game', () => expect(playBotGame(42)).toEqual(playBotGame(42)))
