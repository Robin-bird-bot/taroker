import { describe, expect, it } from 'vitest'
import { dressed, NAME_COLORS } from './colors'

const ann = { name: 'Ann', character: 1, color: 3, inCardColors: false }

describe('what everybody sees of somebody with special colors', () => {
  it('their name has the one they chose, if it is theirs', () => {
    expect(dressed(ann, { colors: ['fiery', 'gold'], color: 'gold' })).toEqual({ ...ann, special: 'gold' })
    expect(dressed(ann, { colors: ['fiery'], color: 'gold' })).toEqual(ann)
    expect(dressed(ann, { colors: ['fiery'], color: null })).toEqual(ann)
  })
  it('one that came from anywhere else is taken away', () => expect(dressed({ ...ann, special: 'gold' }, { colors: [], color: null })).toEqual(ann))
  it('a shade of a color that is not theirs stands still, and all others stay', () => {
    const wears = ['#ff9024~fiery', 12, '#1d74ba', '#ffd166~gold', 3]
    expect(dressed({ ...ann, wears }, { colors: ['fiery'], color: null }).wears).toEqual(['#ff9024~fiery', 12, '#1d74ba', '#ffd166', 3])
    expect(dressed({ ...ann, wears }, { colors: ['fiery', 'gold'], color: null }).wears).toEqual(wears)
    expect(dressed({ ...ann, wears: 7 }, { colors: [], color: null }).wears).toBe(7)
  })
  it('there are fifteen, each with nine shades, and all but the three for Ranked have a price and something to do', () => {
    expect(NAME_COLORS).toHaveLength(15)
    for (const { shades, price, tasks, earnedIn } of NAME_COLORS) expect([shades.length, price === null, tasks.length === 0]).toEqual([9, earnedIn === 'ranked', earnedIn === 'ranked'])
  })
})
