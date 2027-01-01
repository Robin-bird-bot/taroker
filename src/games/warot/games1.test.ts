import { expect, it } from 'vitest'
import { playBotGame } from './bots'
import { checkGames } from './wholeGames'

// 1,000 games in four parts, which run at the same time.
it('bot-only games 1 to 250 all finish, without a mistake', () => checkGames(1, 251), 240_000)

it('the same seed gives the same game', () => expect(playBotGame(42)).toEqual(playBotGame(42)))

// Two cards that tie can keep attacking each other. These games went on for ever until the bots noticed.
it.each([10746, 31098, 51702, 53163])('two bots do not tie for ever (%i)', (game) => {
  expect(playBotGame(game * 104729 + 7).phase).toBe('gameOver')
})
