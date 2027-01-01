import { describe, expect, it } from 'vitest'
import { pondering, thinking } from './thinking'

const many = Array.from({ length: 400 }, (_, i) => (i + 0.5) / 400)
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

describe('how long a computer player takes', () => {
  it('is longer for a hard choice, when it plays Easy or Normal', () => {
    for (const level of ['easy', 'normal']) {
      const time = (hardness: number) => many.map((luck) => thinking(pondering(level, hardness, luck), luck))
      expect(Math.max(...time(0))).toBeLessThan(Math.min(...time(1)))
    }
  })
  it('says nothing when it plays Hard, or the opposite', () => {
    const time = (hardness: number) => many.map((luck) => thinking(pondering('hard', hardness, luck), luck))
    // An easy move takes at least as long as a hard one, and every time there is can happen with both.
    expect(mean(time(0))).toBeGreaterThan(mean(time(1)))
    for (const hardness of [0, 1]) expect([Math.min(...time(hardness)) < 1200, Math.max(...time(hardness)) > 2800]).toEqual([true, true])
  })
  it('is never longer than a person would wait', () => {
    for (const luck of many) for (const hardness of [0, 0.5, 1]) expect(thinking(pondering('hard', hardness, luck), luck)).toBeLessThanOrEqual(3100)
  })
})
