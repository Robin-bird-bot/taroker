import { describe, expect, it } from 'vitest'
import { cloudyShare, movesByRound, oddsIn } from './odds'
import { SKY_LEVELS, SKY_WAYS, STANDARD, TIERS, type SkySettings } from './settings'

const sky = (change: Partial<SkySettings> = {}): SkySettings => ({ ...STANDARD.sky, ...change })
const rounded = (settings: SkySettings, round: number) => oddsIn(settings, round).map((chance) => Math.round(chance * 10) / 10)

describe('how often each kind comes', () => {
  it('is the same every round when set', () => {
    for (const round of [1, 4, 12]) expect(rounded(sky({ way: 'set' }), round)).toEqual([75, 15, 6, 3, 1])
  })
  it('increases from round to round, and stays as it is from round 5', () => {
    const rounds = [1, 2, 3, 4, 5, 6, 20].map((round) => rounded(sky(), round))
    expect(rounds).toEqual([[100, 0, 0, 0, 0], [74, 20, 3, 2, 1], [53, 30, 9, 5, 3], [37, 33, 17, 8, 5], [27, 34, 23, 10, 6], [27, 34, 23, 10, 6], [27, 34, 23, 10, 6]])
  })
  it('climbs from Basic when ascending: 25%, 35%, 25%, 30%', () => {
    const [basic, rising, ascended, planet, anomaly] = oddsIn(sky({ way: 'ascending' }), 7)
    expect([basic, rising, ascended]).toEqual([75, expect.closeTo(16.25), expect.closeTo(6.5625)])
    expect([planet, anomaly]).toEqual([expect.closeTo(1.53125), expect.closeTo(0.65625)])
  })
  it('climbs more easily every round when mixed, up to round 8', () => {
    const basics = Array.from({ length: 10 }, (_, i) => oddsIn(sky({ way: 'mixed' }), i + 1)[0])
    expect(basics[0]).toBeCloseTo(75)
    for (let i = 1; i < 8; i++) expect(basics[i]).toBeLessThan(basics[i - 1])
    expect(basics[8]).toBe(basics[7])
  })
  it('hardly ever brings a rare one when calm, and almost always when it is chaos', () => {
    for (const way of SKY_WAYS) {
      for (const round of [1, 5, 9]) {
        expect(oddsIn(sky({ way, level: 'calm' }), round)[0], `${way} ${round}`).toBeGreaterThan(80)
        expect(oddsIn(sky({ way, level: 'chaos' }), round)[0], `${way} ${round}`).toBeLessThan(4)
      }
    }
    // A Rising one is the usual least on chaos, from round 1 on.
    expect(rounded(sky({ level: 'chaos' }), 1)).toEqual([3, 60, 25, 8, 4])
    expect(SKY_LEVELS.map((level) => cloudyShare(sky({ level })))).toEqual([0.5, 4 / 29, 0.08, 0.04])
  })
  it('gives the share of a kind that is off to the others', () => {
    for (const off of TIERS) {
      const odds = oddsIn(sky({ way: 'set', kinds: TIERS.filter((tier) => tier !== off) }), 3)
      expect(odds[TIERS.indexOf(off)]).toBe(0)
      expect(odds.reduce((a, b) => a + b)).toBeCloseTo(100)
    }
  })
  it('always has something to come, also when only a kind that never comes is left', () => {
    // Only Anomalies, in a round in which none can come.
    expect(oddsIn(sky({ kinds: ['anomaly'] }), 1)).toEqual([0, 0, 0, 0, 100])
    expect(oddsIn(sky({ kinds: ['rising', 'planet'], own: [0, 0, 0, 0, 0] }), 1)).toEqual([0, 100, 0, 0, 0])
  })
  it('can be your own, the same in every round, whatever the rest is', () => {
    const own = sky({ way: 'mixed', level: 'chaos', own: [50, 0, 25, 25, 0] })
    for (const round of [1, 6]) expect(oddsIn(own, round)).toEqual([50, 0, 25, 25, 0])
    expect([cloudyShare(own), movesByRound(own), movesByRound(sky()), movesByRound(sky({ way: 'set' }))]).toEqual([4 / 29, false, true, false])
  })
})
