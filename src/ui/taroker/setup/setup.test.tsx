import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { STANDARD, TIERS } from '../../../games/taroker/settings'
import { nameOf } from '../../../engine/people'
import { myPeople } from '../../table/people'
import { choose, chooseSeats, chosen, NORMAL, parseChosen } from './chosen'
import { screenFor } from '../../table/screen'
import { PlayersPage, RitualsPage, RulesPage, TarotsPage } from './pages'
import { SkyPage } from './SkyPage'

const draw = (page: ReactNode) => renderToStaticMarkup(page)
const count = (html: string, what: RegExp) => html.match(what)?.length ?? 0

afterEach(() => {
  chooseSeats(NORMAL.seats)
  choose(STANDARD)
})

describe('what was chosen', () => {
  it('is the standard game until something is changed', () => {
    expect(parseChosen(null)).toEqual({ seats: 4, settings: STANDARD })
  })
  it('is read back as it was', () => {
    const settings = { ...STANDARD, wins: 5, timer: 30, tarots: { sun: 2 }, ritualsOff: [85], sky: { ...STANDARD.sky, own: [1, 2, 3, 4, 5] } }
    expect(parseChosen(JSON.stringify({ seats: 2, settings }))).toEqual({ seats: 2, settings })
  })
  it('keeps what still fits when part of it does not', () => {
    const saved = { seats: 9, settings: { wins: 99, hands: 5, timer: 'soon', sky: 7, tarots: null, ritualsOff: [85, 4000], burdens: 'rare' } }
    expect(parseChosen(JSON.stringify(saved))).toEqual({ seats: 4, settings: { ...STANDARD, hands: 5, burdens: 'rare' } })
    for (const text of ['oops', '7', 'null', '[]', '{"settings":3}']) expect(parseChosen(text)).toEqual(NORMAL)
  })
  it('never leaves the limits', () => {
    expect(choose({ wins: 9 })).toBe(true)
    expect(choose({ wins: 10 })).toBe(false)
    expect(choose({ sky: { ...STANDARD.sky, kinds: [] } })).toBe(false)
    expect(chosen().settings).toEqual({ ...STANDARD, wins: 9 })
    expect([chooseSeats(5), chooseSeats(1), chooseSeats(2)]).toEqual([false, false, true])
  })
})

describe('the pages', () => {
  it('show for every computer player how well it thinks and how it likes to play', () => {
    chooseSeats(3)
    const html = draw(<PlayersPage screen={screenFor(1440, 900)} />)
    expect(myPeople().slice(1).map((person) => html.includes(`placeholder="${nameOf(person)}"`))).toEqual([true, true, false])
    expect(count(html, />Difficulty</g)).toBe(2)
    expect(count(html, />Archetype</g)).toBe(2)
    expect(count(html, /disabled=""/g)).toBe(0)
  })
  it('say Off and None instead of 0', () => {
    expect(count(draw(<RulesPage />), /<output>Off<\/output>/g)).toBe(2)
    choose({ timer: 45, lastRound: 12 })
    expect(draw(<RulesPage />)).toMatch(/<output>12<.*<output>45 s</)
    expect(draw(<RitualsPage />)).toContain('<output>None</output>')
  })
  it('show how many of each Tarot there are, and the points that are left', () => {
    choose({ tarots: { sun: 2, moon: -2, star: -1 } })
    const html = draw(<TarotsPage />)
    expect(['The Sun: 4', 'The Moon: 0', 'The Star: 1', 'The Fool: 2'].every((text) => html.includes(text))).toBe(true)
    expect(count(html, /<i class="on"/g)).toBe(5)
  })
  it('have all 88 Rituals by kind, and only their switch when they are off', () => {
    choose({ ritualsOff: [85], burdens: 'off' })
    const html = draw(<RitualsPage />)
    expect(count(html, /ritual-item/g)).toBe(88)
    // The 8 about Burdens cannot be switched on without them.
    expect(count(html, /aria-disabled="true"/g)).toBe(8)
    expect(count(html, /aria-pressed="false" aria-disabled/g)).toBe(9)
    choose({ rituals: false })
    expect(count(draw(<RitualsPage />), /ritual-item|<output/g)).toBe(0)
  })
  it('show the chance of every kind, or that it is off', () => {
    expect(draw(<SkyPage />)).toContain('100%')
    choose({ sky: { ...STANDARD.sky, way: 'set', kinds: TIERS.filter((tier) => tier !== 'planet') } })
    const html = draw(<SkyPage />)
    expect([...html.matchAll(/<b>([^<]*)<\/b>/g)].map(([, text]) => text)).toEqual(['77%', '15%', '6%', 'Off', '1%'])
    // Rounds only matter when the chances change by round.
    expect(html).toContain('setup-rounds off')
  })
  it('open your own odds with a slider for each kind', () => {
    choose({ sky: { ...STANDARD.sky, own: [10, 0, 0, 0, 30] } })
    const html = draw(<SkyPage />)
    expect(count(html, /type="range"/g)).toBe(5)
    expect(html).toContain('75%')
    expect(html).not.toContain('setup-rounds')
  })
})
