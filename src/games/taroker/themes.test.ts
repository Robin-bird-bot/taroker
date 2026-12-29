import { describe, expect, it } from 'vitest'
import { TAROTS as DATA, THEME_TEXTS } from '../../data'
import { chooseThemes } from './bots'
import { createGame, taroker } from './rules'
import { isCopy, TAROT_IDS, tarotOf, type TarokerState } from './state'
import { ordinaryTarots, THEMED_IN_DECK } from './settings'
import { tarotDeckFor, THEMED_IDS, themedCards, themeOf, THEMES, type Theme } from './themes'
import { act, missing, refusal } from './testing'

const SEEDS = Array.from({ length: 60 }, (_, i) => i * 977)
const fresh = (seats = 3, seed = 8) => createGame(['You', 'Ash', 'Vesper', 'Rook'].slice(0, seats), seed)
const pick = (state: TarokerState, seat: number, ...themes: Theme[]) => act(state, { type: 'themes', seat, themes })
/** Every way to choose from the five. */
const EVERY = Array.from({ length: 2 ** THEMES.length }, (_, bits) => THEMES.filter((_, i) => bits & (1 << i)))

describe('Tarot decks', () => {
  it('hold two of each of the ordinary 22, and each card has its own name', () => {
    const deck = ordinaryTarots()
    expect(new Set(deck).size).toBe(44)
    for (const id of TAROT_IDS) expect(deck.filter((held) => tarotOf(held) === id)).toHaveLength(2)
    expect(deck.some(isCopy)).toBe(false)
  })
  it('take all 8 of a single theme, and 10 in all when there are more', () => {
    for (const themes of EVERY) {
      for (const seed of SEEDS.slice(0, 12)) {
        const [cards] = themedCards(themes, seed)
        expect(cards).toHaveLength([0, 8][themes.length] ?? THEMED_IN_DECK.normal)
        expect(new Set(cards).size).toBe(cards.length)
        expect(cards.every((id) => themes.includes(themeOf(id)!))).toBe(true)
        // As even as it can be.
        const each = themes.map((theme) => cards.filter((id) => themeOf(id) === theme).length)
        if (themes.length > 1) expect(Math.max(...each) - Math.min(...each)).toBeLessThanOrEqual(1)
      }
    }
  })
  it('leave out different cards every time, and not always from the same theme', () => {
    const decks = SEEDS.map((seed) => themedCards(['fiery', 'hexed', 'plagued'], seed)[0])
    expect(new Set(decks.flat()).size).toBe(24)
    expect(new Set(decks.map((cards) => THEMES.find((theme) => cards.filter((id) => themeOf(id) === theme).length === 4))).size).toBe(3)
  })
  it('are shuffled, the same way for the same seed', () => {
    const [deck] = tarotDeckFor([], 5)
    expect(tarotDeckFor([], 5)[0]).toEqual(deck)
    expect(deck).not.toEqual(ordinaryTarots())
    expect([...deck].sort()).toEqual(ordinaryTarots().sort())
  })
  it('know the theme of all 40', () => {
    expect(THEMED_IDS).toHaveLength(40)
    expect(THEMED_IDS.every((id) => themeOf(id) !== null)).toBe(true)
    expect(DATA.taroker.some(({ id }) => THEMES.some((theme) => id.startsWith(theme)))).toBe(false)
    expect(TAROT_IDS.every((id) => themeOf(id) === null)).toBe(true)
    expect(THEME_TEXTS.map(({ id }) => id)).toEqual([...THEMES])
  })
})

describe('choosing themes', () => {
  it('comes first, and nothing else can be done until everyone has chosen', () => {
    const state = fresh()
    expect(state.phase).toBe('themes')
    expect(taroker.waitingFor(state)).toEqual([0, 1, 2])
    expect(refusal(state, { type: 'begin', seat: 0 })).toMatch(/themes/)
    expect(refusal(state, { type: 'nextRound' })).toMatch(/themes/)
    const chosen = pick(state, 1, 'hexed')
    expect(taroker.waitingFor(chosen)).toEqual([0, 2])
    expect(refusal(chosen, { type: 'themes', seat: 1, themes: [] })).toMatch(/already/)
    const all = pick(pick(chosen, 0), 2, 'fiery', 'plagued')
    expect([all.phase, all.round, missing(all)]).toEqual(['rituals', 1, null])
    expect(all.players.map(({ hand, tarots, themes }) => [hand.length, tarots.length, themes])).toEqual([[7, 3, []], [7, 3, ['hexed']], [7, 3, ['fiery', 'plagued']]])
    expect(refusal(all, { type: 'themes', seat: 0, themes: [] })).toMatch(/start of a game/)
  })
  it('refuses a theme that does not exist, or the same one twice', () => {
    expect(refusal(fresh(), { type: 'themes', seat: 0, themes: ['icy' as Theme] })).toMatch(/no such/)
    expect(refusal(fresh(), { type: 'themes', seat: 0, themes: ['fiery', 'fiery'] })).toMatch(/no such/)
  })
  it('gives the same game whoever chooses first', () => {
    const wants: Theme[][] = [['fiery'], [], ['celestial', 'corrupted', 'hexed']]
    const play = (order: number[]) => order.reduce((state, seat) => pick(state, seat, ...wants[seat]), fresh())
    const first = play([0, 1, 2])
    for (const order of [[2, 1, 0], [1, 0, 2], [1, 2, 0]]) expect(play(order)).toEqual(first)
  })
  it('tells nobody what the others chose, nor which Constellation is coming', () => {
    const [one, other] = [pick(fresh(), 1, 'fiery'), pick(fresh(), 1, 'hexed', 'plagued')]
    expect(taroker.viewFor(one, 0)).toEqual(taroker.viewFor(other, 0))
    expect(taroker.viewFor(one, 0).players.map(({ isChoosing }) => isChoosing)).toEqual([true, false, true])
    expect([taroker.viewFor(one, 0).themes, taroker.viewFor(one, 1).themes]).toEqual([null, ['fiery']])
    const skies = SEEDS.map((seed) => taroker.viewFor(fresh(3, seed), 0).constellation)
    expect(new Set(skies).size).toBe(1)
  })
  it('lets computer players take up to three', () => {
    const counts = SEEDS.map((seed) => chooseThemes(seed))
    expect(new Set(counts.map((themes) => themes.length))).toEqual(new Set([0, 1, 2, 3]))
    expect(new Set(counts.flat())).toEqual(new Set(THEMES))
  })
})
