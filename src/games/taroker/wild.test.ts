import { expect, it } from 'vitest'
import { stepPoints } from './scoring'
import { tarotOf, type TarokerState, type TarotId } from './state'
import { missing, themedCount, withThemes } from './testing'
import { THEMED_IDS, THEMES } from './themes'
import { createGame, taroker, type TarokerAction } from './rules'
import { wildPlayer, wildStep } from './wild.testing'

/** After every action: nothing lost, every score adds up, and the state is plain data. */
function check(state: TarokerState) {
  const wrong = missing(state)
  if (wrong) throw new Error(wrong)
  for (const { played } of taroker.viewFor(state, 0).players) {
    for (const { total, steps, faceDown } of played) {
      if (total < 0) throw new Error('a hand below 0')
      if (!faceDown && steps.reduce((sum, step) => sum + stepPoints(step), 0) !== total) throw new Error(`a hand of ${total} does not add up`)
    }
  }
}

/** Where something is that a saved game would not give back the same. */
function findOdd(value: unknown, path = 'state'): string | null {
  if (value === undefined || typeof value === 'function' || Object.is(value, -0) || Number.isNaN(value)) return `${path} is ${Object.is(value, -0) ? '-0' : String(value)}`
  if (value === null || typeof value !== 'object') return null
  for (const [key, each] of Object.entries(value)) {
    const odd = findOdd(each, `${path}.${key}`)
    if (odd) return odd
  }
  return null
}

it.each([2, 3, 4])('people who do anything they are allowed to, %i of them, never break the game', (seats) => {
  const [FIRST, GAMES] = [Number(process.env.FIRST ?? 1), Number(process.env.GAMES ?? 6)]
  const used = new Set<TarotId>()
  for (let game = FIRST; game < FIRST + GAMES; game++) {
    const choose = wildPlayer(game * 31 + seats)
    let state = withThemes(createGame(Array.from({ length: seats }, (_, i) => `Player ${i}`), game * 977 + seats), ...THEMES)
    const themed = themedCount(state)
    const done: TarokerAction[] = []
    try {
      for (let step = 0; step < 400 && state.phase !== 'gameOver'; step++) {
        let action: TarokerAction
        ;[state, action] = wildStep(state, choose)
        done.push(action)
        check(state)
        if (themedCount(state) !== themed) throw new Error('a themed Tarot was lost or copied')
        if (action.type === 'tarot') used.add(tarotOf(action.tarot))
        if (action.type === 'play') action.tarots?.forEach((held) => used.add(tarotOf(held)))
      }
      const odd = findOdd(state)
      if (odd) throw new Error(`Not plain data: ${odd}`)
    } catch (error) {
      throw new Error(`Game ${game} of ${seats}: ${(error as Error).message}\n${done.slice(-5).map((action) => JSON.stringify(action)).join('\n')}`)
    }
  }
  if (GAMES >= 100) expect(THEMED_IDS.filter((id) => !used.has(id))).toEqual([])
}, 90_000)
