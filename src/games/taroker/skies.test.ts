import { describe, expect, it } from 'vitest'
import { BY_TIER, tierOf, type ConstellationId } from './constellations'
import { cloudyShare, oddsIn } from './odds'
import { playAction } from './rules'
import { SKY_LEVELS, SKY_WAYS, STANDARD, TIERS, type SkySettings } from './settings'
import { drawSky, lookAhead, newSkies } from './skies'
import { act, cards, hold, start } from './testing'
import { viewFor } from './view'

const sky = (change: Partial<SkySettings> = {}): SkySettings => ({ ...STANDARD.sky, ...change })
/** Draws many in a row, as if it were always the same round. */
function draw(settings: SkySettings, round: number, count: number, seed = 7) {
  let skies = newSkies()
  return Array.from({ length: count }, (): ConstellationId => {
    let id: ConstellationId
    ;[id, skies, seed] = drawSky({ skies, seed, players: [], settings: { sky: settings } }, round)
    return id
  })
}
const share = (drawn: ConstellationId[], fits: (id: ConstellationId) => boolean) => (drawn.filter(fits).length / drawn.length) * 100

describe('drawing Constellations', () => {
  const MANY = 10_000
  it.skipIf(BY_TIER.rising.length === 0).each(SKY_WAYS.flatMap((way) => SKY_LEVELS.map((level) => [way, level] as const)))('keeps to the chances: %s, %s', (way, level) => {
    for (const round of [1, 3, 8]) {
      const settings = sky({ way, level })
      const drawn = draw(settings, round, MANY, round)
      oddsIn(settings, round).forEach((chance, i) => expect(Math.abs(share(drawn, (id) => tierOf(id) === TIERS[i]) - chance), `${TIERS[i]} in round ${round}`).toBeLessThan(1.6))
    }
  })
  it('makes Cloudy Sky as common as it should be among the basic ones', () => {
    for (const level of SKY_LEVELS) {
      const settings = sky({ level, kinds: ['basic'] })
      expect(Math.abs(share(draw(settings, 1, MANY), (id) => id === 'cloudy-sky') - cloudyShare(settings) * 100), level).toBeLessThan(2)
    }
    // Four times as likely as any other, normally.
    const drawn = draw(sky(), 1, MANY * 3)
    const often = share(drawn, (id) => id === 'cloudy-sky')
    for (const id of BY_TIER.basic) if (id !== 'cloudy-sky') expect(often / share(drawn, (each) => each === id)).toBeCloseTo(4, 0)
  })
  it('never brings the same one twice in a row, but for clouds on Calm', () => {
    const inARow = (list: ConstellationId[]) => list.filter((id, i) => id === list[i - 1])
    for (const level of ['normal', 'wild', 'chaos'] as const) expect(inARow(draw(sky({ level }), 4, 3000)), level).toEqual([])
    const calm = draw(sky({ level: 'calm' }), 4, 3000)
    expect(new Set(inARow(calm))).toEqual(new Set(['cloudy-sky']))
    expect(calm.some((id, i) => i > 1 && id === 'cloudy-sky' && calm[i - 1] === id && calm[i - 2] === id)).toBe(false)
  })
  it('goes through all of a kind before one comes back', () => {
    const drawn = draw(sky(), 1, 60).filter((id) => id !== 'cloudy-sky')
    expect(new Set(drawn.slice(0, 25)).size).toBe(25)
  })
  it('leaves out what somebody has won, until there is nothing else', () => {
    const won = BY_TIER.basic.filter((id) => id !== 'cloudy-sky').slice(3)
    const [id] = drawSky({ skies: newSkies(), seed: 3, players: [{ constellations: won }] as never, settings: { sky: sky() } }, 1)
    expect(won as string[]).not.toContain(id)
  })
  it('can show the next few, all different', () => {
    const state = { ...start(3), skies: newSkies() }
    for (let seed = 1; seed < 40; seed++) {
      const [seen] = lookAhead({ ...state, seed }, 3)
      expect(new Set([...seen, state.constellation]).size).toBe(4)
    }
  })
  it('is a secret: nothing a player sees has it', () => {
    const state = { ...start(3), skies: newSkies(['virgo', 'libra']) }
    const seen = JSON.stringify(viewFor(state, 0))
    for (const word of ['skies', 'virgo', 'libra']) expect(seen).not.toContain(word)
  })
  it('gives a round its Constellation, and whoever wins the round keeps it', () => {
    let state = { ...start(3), skies: newSkies(['leo', 'taurus']) }
    while (state.phase === 'playing') {
      const seat = state.turn
      const text = `${['5', 'K', '8'][seat]}${'pcs'[state.players[seat].played.length]}`
      state = act(hold(state, seat, text), playAction(seat, cards(text)))
    }
    expect(state.players.map(({ constellations }) => constellations)).toEqual([[], ['canis-major'], []])
    state = act(state, { type: 'nextRound' })
    expect(state.constellation).toBe('leo')
    expect(state.log.at(-1)).toEqual({ type: 'round', round: 4, constellation: 'leo' })
  })
})
