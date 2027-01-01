import { describe, expect, it } from 'vitest'
import { WAROT_ECONOMY, WAROT_PACKS, WAROT_SPELLS, WAROT_SPOILS, WAROT_WAR_ITEMS } from '.'

/** What a text can say instead of the number, for those that are not written as one. */
const WORDS: Record<string, RegExp> = { 1: /\b1\b|\ban? |\bone\b|\bone more\b|\bOnce\b|\bnext turn\b/, 2: /\b2\b|\btwo\b|\btwice\b/ }
const says = (text: string, value: number) => (WORDS[Math.abs(value)] ?? new RegExp(`\\b${Math.abs(value)}\\b`)).test(text)
/** Numbers that no text speaks of, and why. */
const SILENT: Record<string, string[]> = {
  // "May", and the chance is in the rules.
  chance: ['storm', 'fiery', 'windy'],
  // "Winded" is explained by the word itself. Ice melts after two turns in every text.
  turns: ['gale', 'windbolt', 'windstorm'],
  // So that it cannot go on for ever.
  mostHits: ['thunderstorm'],
  // The middle lane is the second one.
  lane: ['bmiddle'],
}

describe('the numbers of spells and War items are those of their texts', () => {
  it.each([...WAROT_SPELLS, ...WAROT_WAR_ITEMS, ...WAROT_SPOILS].map((one) => [one.id, one] as const))('%s', (id, one) => {
    const { stars: _, copies: __, minimumBid: ___, weight: ____, botValue: _____, ...fields } = one as unknown as Record<string, unknown>
    for (const [name, value] of Object.entries(fields)) {
      if (typeof value !== 'number' || SILENT[name]?.includes(id)) continue
      const text = [one.text, 'textOnTable' in one ? one.textOnTable : ''].join(' ')
      expect([id, name, says(text, name === 'chance' ? value * 100 : value)]).toEqual([id, name, true])
      // A minus in the data is a minus or a loss in the text.
      if (value < 0) expect([id, /−|less|lower|loses/.test(text)]).toEqual([id, true])
    }
  })
})
it('spells come as many times as their stars say, and every cost can be read', () => {
  for (const { copies, stars, cost, pickFor = '' } of WAROT_SPELLS) {
    expect(copies).toBe(WAROT_ECONOMY.copiesByStars[stars])
    expect(cost + pickFor).toMatch(/^[rbwa]*$|^x$/)
  }
})
it('the words for the minimum bid of a pack say the same as its numbers', () => {
  for (const { minimumBid, minimum: { bid, from, each } } of WAROT_PACKS) {
    expect(minimumBid).toContain(String(bid ?? each))
    if (from) expect(minimumBid).toContain(String(from))
    expect(/each/.test(minimumBid)).toBe(each !== undefined)
  }
})
it('the chances of gems add up to 1', () => expect(WAROT_ECONOMY.gems.reduce((sum, { chance }) => sum + chance, 0)).toBeCloseTo(1))
