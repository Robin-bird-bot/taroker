import { describe, expect, it } from 'vitest'
import { BOT_KINDS } from '../data'
import { brainName, readChosen, settleBrain, USUAL } from './brains'

const KINDS = BOT_KINDS.taroker

describe('what kind of computer player somebody is', () => {
  it('keeps a choice, and makes the usual one of anything else', () => {
    expect(readChosen({ level: 'hard', archetype: 'gambler' }, KINDS)).toEqual({ level: 'hard', archetype: 'gambler' })
    expect(readChosen({ level: 'random', archetype: 'gone' }, KINDS)).toEqual({ level: 'random', archetype: 'random' })
    for (const nothing of [undefined, null, 7, 'hard', {}]) expect(readChosen(nothing, KINDS)).toEqual(USUAL)
  })
  it('decides what was left to chance, every one of them as often', () => {
    expect(settleBrain({ level: 'easy', archetype: 'steady' }, KINDS, 1)).toEqual({ level: 'easy', archetype: 'steady' })
    const all = Array.from({ length: 3000 }, (_, seed) => settleBrain({ level: 'random', archetype: 'random' }, KINDS, seed * 7919))
    for (const { id } of KINDS.levels) expect(all.filter(({ level }) => level === id).length / 3000).toBeCloseTo(1 / KINDS.levels.length, 1)
    for (const { id } of KINDS.archetypes) expect(all.filter(({ archetype }) => archetype === id).length / 3000).toBeCloseTo(1 / KINDS.archetypes.length, 1)
  })
  it('has a name', () => expect(brainName({ level: 'hard', archetype: 'steady' }, KINDS)).toBe('Hard Steady'))
  it('the usual one, the stand-in and the master exist in both games', () => {
    for (const { levels, archetypes } of Object.values(BOT_KINDS)) {
      expect(levels.map(({ id }) => id)).toEqual(expect.arrayContaining(['normal', 'hard']))
      expect(archetypes.map(({ id }) => id)).toContain('tactical')
    }
  })
})
