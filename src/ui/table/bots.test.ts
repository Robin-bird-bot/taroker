import { afterEach, describe, expect, it } from 'vitest'
import { BOT_KINDS, GAMES } from '../../data'
import { USUAL } from '../../engine/brains'
import { chooseBot, chooseEveryBot, chosenBots, forgetBot, MOST_BOTS, parseBots, resetBots, settleBots, wordsFor } from './bots'

const hard = { level: 'hard', archetype: 'tactical' }
const easy = { level: 'easy', archetype: 'random' }
afterEach(() => GAMES.forEach(resetBots))

describe('what computer players are like', () => {
  it('is Normal and Random until something is chosen, also when what was saved is damaged or from before', () => {
    expect(chosenBots('warot', 2)).toEqual([USUAL, USUAL])
    for (const text of [null, 'oops', '7', '[]', '{"warot":3}', '{"taroker":[]}']) expect(parseBots(text)).toEqual({ taroker: [], warot: [] })
    expect(parseBots(JSON.stringify({ warot: [hard, { level: 'godlike' }, null] })).warot).toEqual([hard, USUAL, USUAL])
  })
  it('is remembered for each of them in each game, and a new one is like the last', () => {
    chooseBot('warot', 1, hard)
    expect(chosenBots('warot', 3)).toEqual([USUAL, hard, hard])
    expect(chosenBots('taroker', 1)).toEqual([USUAL])
    chooseBot('warot', 2, easy)
    forgetBot('warot', 1)
    expect(chosenBots('warot', 2)).toEqual([USUAL, easy])
    chooseEveryBot('warot', hard)
    expect(chosenBots('warot', MOST_BOTS)).toEqual(Array.from({ length: MOST_BOTS }, () => hard))
  })
  it('is settled when a game begins: what was chosen stays, and Random becomes something', () => {
    chooseBot('warot', 0, hard)
    chooseBot('warot', 1, easy)
    const ways = new Set<string>()
    for (let seed = 0; seed < 60; seed++) {
      const [first, second] = settleBots('warot', 2, seed)
      expect(first).toEqual(hard)
      expect(second.level).toBe('easy')
      ways.add(second.archetype)
    }
    expect([...ways].sort()).toEqual(BOT_KINDS.warot.archetypes.map(({ id }) => id).sort())
    expect(wordsFor('warot', easy)).toEqual(['Easy', 'Random'])
  })
})
