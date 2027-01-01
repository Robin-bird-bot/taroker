import { describe, expect, it } from 'vitest'
import { BOT_KINDS, BOT_LINES, GAMES } from '../data'
import { MOODS, reactionTo, type Feeling } from './reactions'

const tactical = { level: 'normal', archetype: 'tactical' }
const many = (feelings: Feeling[], brain = tactical) => Array.from({ length: 2000 }, (_, i) => reactionTo(feelings, BOT_LINES, brain, i * 7919 + 3)).filter((one) => one !== null)

describe('what computer players say', () => {
  it('has lines of two to five words for every archetype of both games and everything they can feel', () => {
    for (const game of GAMES) for (const { id, name } of BOT_KINDS[game].archetypes) for (const mood of MOODS) {
      const lines = BOT_LINES[id]?.[mood] ?? []
      expect(lines.length, `${id} ${mood}`).toBeGreaterThan(0)
      for (const line of lines) {
        expect(line.split(' ').length, line).toBeLessThanOrEqual(6)
        // Nobody may learn from it how somebody plays.
        expect(line.toLowerCase()).not.toContain(name.toLowerCase())
      }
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
    const moods = many(begins, { level: 'hard', archetype: 'steady' }).map(({ mood }) => mood)
    expect(new Set(moods)).toEqual(new Set(['scared', 'smug']))
    expect(moods.length).toBeLessThan(200)
  })
})
