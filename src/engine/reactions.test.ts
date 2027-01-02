import { describe, expect, it } from 'vitest'
import { CHARACTER_LINES } from '../data'
import { CHARACTERS } from './people'
import { MOODS, reactionTo, type Feeling } from './reactions'

const many = (feelings: Feeling[], level = 'normal') => Array.from({ length: 2000 }, (_, i) => reactionTo(feelings, CHARACTER_LINES[1], { level }, i * 7919 + 3)).filter((one) => one !== null)

describe('what computer players say', () => {
  it('has lines for all 22 characters and the Reaper, for everything they can feel', () => {
    expect(CHARACTER_LINES).toHaveLength(CHARACTERS + 1)
    CHARACTER_LINES.forEach((lines, character) => {
      for (const mood of MOODS) {
        expect(lines[mood]?.length, `${character} ${mood}`).toBeGreaterThan(0)
        for (const line of lines[mood]!) expect(line.split(' ').length, line).toBeLessThanOrEqual(7)
      }
    })
  })
  it('goes by the character alone: how somebody plays changes nothing about the words', () => {
    const feelings: Feeling[] = [{ at: 1, mood: 'win', odds: 1 }]
    for (let luck = 0; luck < 50; luck++) {
      const said = ['easy', 'normal', 'hard'].map((level) => reactionTo(feelings, CHARACTER_LINES[13], { level }, luck)!.text)
      expect(new Set(said).size).toBe(1)
      expect(CHARACTER_LINES[13].win).toContain(said[0])
    }
  })
  it('comes as often as it should, one at a time', () => {
    expect(many([]).length).toBe(0)
    const some = many([{ at: 1, mood: 'win', odds: 0.5 }]).length
    expect(some).toBeGreaterThan(900)
    expect(some).toBeLessThan(1100)
  })
  it('only who plays Hard acts, in both directions', () => {
    const begins: Feeling[] = [{ at: 1, mood: 'think', odds: 0 }]
    expect(many(begins)).toHaveLength(0)
    const moods = many(begins, 'hard').map(({ mood }) => mood)
    expect(new Set(moods)).toEqual(new Set(['scared', 'smug']))
    expect(moods.length).toBeLessThan(200)
  })
})
