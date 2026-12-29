import { describe, expect, it } from 'vitest'
import { BY_TIER, constellation, type ConstellationId } from '.'
import { NOTHING_AROUND, type Around } from './effect'
import { handsFrom, scoreHand, stepPoints, type Setting } from '../scoring'
import type { CardFacts } from '../cards'
import { cards, start, table, totals } from '../testing'
import texts from '../../../data/constellations-advanced.json'

/* What the rare Constellations do to a score. */

const faces = (text: string) => cards(text) as CardFacts[]
const under = (sky: ConstellationId, text: string, around: Partial<Around> = {}, more: Setting = {}) => scoreHand(cards(text), sky, { ...more, around: { ...NOTHING_AROUND, ...around } })?.total ?? null

it('has an effect for each of the 69 cards, in the kind it belongs to', () => {
  const { basic, ...rare } = BY_TIER
  expect(basic).toContain('cloudy-sky')
  for (const [tier, ids] of Object.entries(rare)) expect([...ids].sort(), tier).toEqual(texts.filter((card) => card.tier === tier).map(({ id }) => id).sort())
  expect(texts).toHaveLength(69)
})

describe('what each is worth', () => {
  it.each([
    ['cloudy-sky', 'Kp Kc 3s 3w', 32],
    ['ursa-major-rising', '7p 7c', 0],
    ['ursa-major-rising', 'Kp Kc 3s 3w', 26],
    ['ursa-major-rising', '8p 8c', 16],
    ['ursa-minor-rising', 'Kp Kc 3s 3w', 6],
    ['ursa-minor-rising', 'Ap', 11],
    ['orion-rising', 'Jp Jc', 32],
    ['orion-rising', 'Kp Kc', 26],
    ['canis-major-rising', 'Kp Kc 3p 3c', 38],
    ['canis-major-rising', 'Kp', 19],
    ['canis-major-rising', 'Kp Kc Ks', 39],
    ['cassiopeia-rising', 'Qp Qc', 40],
    ['cassiopeia-rising', 'Kp Kc', 16],
    ['cassiopeia-rising', '3p', 0],
    ['cassiopeia-rising', 'Kp Kc Qs Qw', 66],
    ['pegasus-rising', 'Ap Ac', 60],
    ['hydrus-rising', '5c 6p 7c 8c', 26], // four cards lose nothing here
    ['hydrus-rising', '5c 6c 7c 8c', 41],
    ['hydrus-rising', '2c 3p 4c 5c 6c 7s 8c 9c', 44],
    ['hydrus-rising', '2c 3p 4c 5c 6c 7s 8c 9c 10c', null],
    ['hydrus-rising', '2c 5c 7c 9c', null], // flushes still need five
    ['pisces-rising', 'Kp Kc', 36],
    ['pisces-rising', 'Kp Kc 3s 3w', 42],
    ['pisces-rising', 'Kp Kc Ks', 39],
    ['aquarius-rising', '2p 2c', 26],
    ['aquarius-rising', '5p 5c', 10],
    ['capricornus-rising', 'Kc Kp', 30],
    ['scorpius-rising', 'Kw Kp Ks Kc', 23 + 18 + 3 + 3 + 10],
    ['scorpius-rising', '9s 9c', 0],
    ['leo-rising', 'Kp Kc 3s 3w', 42],
    ['leo-rising', 'Qp Qc', 24],
    ['ursa-major-ascended', '7p 7c', -10],
    ['ursa-major-ascended', 'Kp Kc 3s 3w', 16],
    ['ursa-minor-ascended', 'Kp Kc', -10],
    ['ursa-minor-ascended', 'Kp Kc Ks Ap Ac', 15],
    ['orion-ascended', 'Jp Ac Js', null],
    ['orion-ascended', 'Jp Jc', 32],
    ['cassiopeia-ascended', 'Qp Qc', 40],
    ['cassiopeia-ascended', 'Kp Kc', 26],
    ['pegasus-ascended', 'Ap Ac Ks Kw', 52], // once, however many Aces
    ['pegasus-ascended', '10p Jp Qp Kp Ap', 142],
    ['pegasus-ascended', 'Kp Kc', 26],
    ['hydrus-ascended', '2c 3p 4c 5c 6c 7s 8c 9c 10c Jc Qc Kc Ac', 101],
    ['hydrus-ascended', '5c 6p 7c 8c', 26],
    ['capricornus-ascended', 'Kc Ks', 31],
    ['scorpius-ascended', 'Kw Kp', 46],
    ['virgo-ascended', 'Kp Ac', 96],
    ['virgo-ascended', 'Ap 2c', 52],
    ['virgo-ascended', '7p 8c', 60],
    ['virgo-ascended', 'Kp Kc', null],
    ['virgo-ascended', 'Kp *', 100],
    ['virgo-ascended', 'Kp Kc Ks', 39],
    ['leo-ascended', 'Kp Kc Qs Qw', 72],
    ['leo-ascended', 'Kp Kc', 50],
    ['leo-ascended', 'Qp Qc', 24],
    ['neptune', 'Kp Kc 3s 3w', 128],
    ['neptune', 'Kp Kc Ks', 39],
    ['neptune', 'Kc Jc 8c 5c 2c', 176], // what the hand itself pays is counted four times too
    ['jupiter', '2c 3p 4c 5c 6c 7s 8c', 35],
    ['jupiter', '2c 3c 4c 5c 7c 9c Kc', 48],
    ['jupiter', '5c 6p 7c 8c', null],
    ['venus', '2p 2c', 26],
    ['venus', 'Kp Kc', 4],
    ['venus', 'Ap', 11],
    ['venus', '3p 3c', 24],
    ['venus', '5c 6p 7c 8c 9c', 10 + 9 + 8 + 7 + 6], // still a straight
    ['super-moon', 'Kp Kc 3s 3w', 40],
    ['super-moon', '10p Jp Qp Kp Ap', 75],
    ['super-moon', '*', 10],
    ['micro-moon', 'Kp Kc 3s 3w', 4],
    ['micro-moon', '*', 1],
  ] as [ConstellationId, string, number | null][])('%s: %s scores %s', (sky, text, total) => expect(under(sky, text)).toBe(total))

  it.each([
    ['andromeda-rising', 'Kp Kc', { wins: 2 }, 16],
    ['andromeda-rising', 'Kp Kc', { wins: 0 }, 26],
    ['andromeda-rising', '2p', { wins: 3 }, 0],
    ['monoceros-ascended', 'Kc Ks', { highCards: faces('Kp') }, 66],
    ['monoceros-ascended', '9p 9c', { highCards: faces('Kp') }, 28],
    ['monoceros-ascended', '9p 9c', { highCards: faces('Kp Kw 9s') }, 18 + 10 + 40],
    ['uranus', 'Kp Kc', { roll: 17 }, 34],
    ['uranus', '*', { roll: 17 }, 17],
    ['uranus', '10p Jp Qp Kp Ap', { roll: 1 }, 30],
  ] as [ConstellationId, string, Partial<Around>, number][])('%s: %s with %j scores %i', (sky, text, around, total) => expect(under(sky, text, around)).toBe(total))

  it.each(['taurus-rising', 'taurus-ascended'] as ConstellationId[])('%s gives 10 to every card of the last hand', (sky) => {
    let state = table(start(2, 5, sky), 0, 'Kp Kc')
    expect(totals(state, 0)).toEqual([26])
    state = table(table(state, 0, '9p 9c'), 0, '4p 4c 4s')
    expect(totals(state, 0)).toEqual([26, 18, 42])
  })
  it('Monoceros Ascended counts High Cards played before and after, but not the High Card itself', () => {
    const state = table(table(table(start(2, 5, 'monoceros-ascended'), 0, '9p 9c'), 0, '9s'), 0, 'Kp Ks')
    // The 9 of Swords gives each other 9 a 20, and the King of Swords a 10. It gets nothing from itself.
    expect(totals(state, 0)).toEqual([58, 9, 36])
  })
  it('Andromeda Rising counts the victories somebody has', () => {
    const state = table(start(2, 5, 'andromeda-rising'), 0, 'Kp Kc')
    expect(totals({ ...state, players: state.players.map((player) => ({ ...player, wins: 2 })) }, 0)).toEqual([16])
  })
  it('Saturn doubles what a Tarot adds, and not what one takes away', () => {
    const total = (sky: ConstellationId, tarot: 'star' | 'moon' | 'strength' | 'chariot') => totals(table(start(2, 5, sky), 0, 'Kc Ks 3s 3w', [tarot]), 0)[0]
    for (const tarot of ['star', 'moon', 'chariot'] as const) {
      const change = total('cloudy-sky', tarot) - 32
      expect(total('saturn', tarot) - 32, tarot).toBe(change > 0 ? change * 2 : change)
    }
    expect(total('cloudy-sky', 'star')).toBeGreaterThan(32)
  })
})

describe('Jokers', () => {
  it.each([
    ['ursa-minor-rising', '10c Jp Ks Aw *', 21], // it has to be the Queen
    ['orion-rising', 'Jp *', 32],
    ['pegasus-ascended', 'Kp Qc Js 10p *', (46 + 0) * 2], // as an Ace it doubles the straight
    ['leo-rising', 'Kp *', 40],
    ['venus', '2p *', 26],
    ['monoceros-ascended', '9p *', 18],
  ] as [ConstellationId, string, number][])('%s: %s scores %i', (sky, text, total) => expect(under(sky, text)).toBe(total))
})

describe('which hands may be played', () => {
  const may = (sky: ConstellationId, text: string, around: Partial<Around> = {}) => handsFrom(cards(text), sky, { bars: {}, around: { ...NOTHING_AROUND, ...around } }).map(({ hand }) => hand)
  it('Canis Major Ascended: only flushes', () => {
    expect([may('canis-major-ascended', 'Kp Kc'), may('canis-major-ascended', 'Kc'), may('canis-major-ascended', 'Kc Jc 8c 5c 2c'), may('canis-major-ascended', '5c 6c 7c 8c 9c')]).toEqual([[], [], ['flush'], ['straight-flush']])
    // The Jokers make a flush too, though something else would be worth more.
    expect(may('canis-major-ascended', '9c 9w 5c * *')).toEqual([])
    expect(may('canis-major-ascended', '9c 6c 5c * *')).toEqual(expect.arrayContaining(['flush', 'straight-flush']))
  })
  it.each(['gemini-rising', 'gemini-ascended'] as ConstellationId[])('%s: the kind of the first hand, also of Jokers', (sky) => {
    expect([may(sky, 'Kp Kc'), may(sky, 'Kp Kc', { kind: 'pair' }), may(sky, 'Kp Kc', { kind: 'flush' })]).toEqual([['pair'], ['pair'], []])
    expect(may(sky, 'Kp Kc * *', { kind: 'two-pair' })).toEqual(['two-pair'])
  })
  it('Capricornus Ascended: only Swords and Cups', () => {
    expect([may('capricornus-ascended', 'Kc Ks'), may('capricornus-ascended', 'Kc Kp'), may('capricornus-ascended', 'Kw')]).toEqual([['pair'], [], []])
    // A Joker has no suit of its own.
    expect(may('capricornus-ascended', 'Kc *')).toEqual(['pair'])
  })
  it('Pisces Ascended: no pair of a rank that lies in one of your hands', () => {
    expect([may('pisces-ascended', 'Kp Kc', { ranks: ['9'] }), may('pisces-ascended', 'Kp Kc', { ranks: ['9', 'K'] }), may('pisces-ascended', 'Kp Kc 3s 3w', { ranks: ['K'] })]).toEqual([['pair'], [], ['two-pair']])
  })
})

it('explains every total', () => {
  for (const sky of [...BY_TIER.basic, ...BY_TIER.rising, ...BY_TIER.ascended, ...BY_TIER.planet, ...BY_TIER.anomaly]) {
    for (const text of ['Kp', 'Kp Kc', 'Ap Ac 2s 2w', 'Kc Jc 8c 5c 2c', 'Qs Qp Qc 3p 3w', '9c 10p Js Qw *', '10p Jp Qp Kp Ap']) {
      const made = scoreHand(cards(text), sky, { isLast: true, around: { ...NOTHING_AROUND, roll: 7, wins: 2, highCards: faces('Qw') } })
      if (!made) continue
      expect(made.steps.reduce((sum, step) => sum + stepPoints(step), 0), `${sky} ${text}`).toBe(made.total)
      if (!constellation(sky).below) expect(made.total).toBeGreaterThanOrEqual(0)
    }
  }
})
