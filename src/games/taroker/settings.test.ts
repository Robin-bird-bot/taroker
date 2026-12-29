import { describe, expect, it } from 'vitest'
import { playBotGame } from './bots'
import { partsOf, RITUAL_IDS } from './rituals'
import { createGame, playAction, taroker } from './rules'
import { ALTAR_PLACES, LIMITS, ordinaryTarots, placesIn, settingsProblem, STANDARD, THEMED_IN_DECK, TIMES, type GameSettings } from './settings'
import { tarotOf, type TarokerState } from './state'
import { act, anySettings, cards, hold, missing, throughAltar, withThemes } from './testing'
import { themeOf, THEMES } from './themes'

const NAMES = ['You', 'Ash', 'Vesper', 'Rook']
const having = (change: Partial<GameSettings>): GameSettings => ({ ...STANDARD, ...change })
const game = (change: Partial<GameSettings> = {}, seats = 3, seed = 8) => createGame(NAMES.slice(0, seats), seed, having(change), Array(40).fill('canis-major'))
const begun = (...of: Parameters<typeof game>) => {
  const state = game(...of)
  return state.phase === 'themes' ? withThemes(state) : state
}
/** Everyone plays High Cards of their own rank until the round is over. */
function playRound(before: TarokerState, ranks: string[]): TarokerState {
  let state = throughAltar(before)
  while (state.phase === 'playing') {
    const { turn } = state
    const text = `${ranks[turn]}${'pcsw'[state.players[turn].played.length % 4]}`
    state = act(hold(state, turn, text), playAction(turn, cards(text)))
  }
  return state
}
const next = (state: TarokerState) => act(state, { type: 'nextRound' })

describe('what a game can be set to', () => {
  it('is the standard one unless something else is chosen', () => {
    expect(settingsProblem(STANDARD)).toBe(null)
    expect(createGame(NAMES, 4).settings).toEqual(STANDARD)
  })
  it.each(Object.entries(LIMITS))('%s stays within its limits', (name, [least, most]) => {
    for (const value of [least, most]) expect(settingsProblem(having({ [name]: value }))).toBe(null)
    for (const value of [least - 1, most + 1, least + 0.5, NaN, '3', undefined]) {
      if (name === 'lastRound' && value === 0) continue
      expect(settingsProblem(having({ [name]: value }))).toMatch(name)
      expect(() => game({ [name]: value })).toThrow()
    }
  })
  it('has a last round or none, and never only one round', () => {
    expect(settingsProblem(having({ lastRound: 0 }))).toBe(null)
    expect(settingsProblem(having({ lastRound: 1 }))).not.toBe(null)
  })
  it('refuses times, levels and names that do not exist', () => {
    for (const timer of TIMES) expect(settingsProblem(having({ timer }))).toBe(null)
    const wrong: object[] = [
      { timer: 25 }, { burdens: 'many' }, { rituals: 1 }, { ritualsOff: [1000] }, { ritualsOff: [85, 85] }, { places: 'none' }, { tarots: { 'fiery-sun': 1 } },
      { sky: { ...STANDARD.sky, way: 'up' } }, { sky: { ...STANDARD.sky, level: 'mad' } }, { sky: { ...STANDARD.sky, kinds: [] } }, { sky: { ...STANDARD.sky, own: [1, 2] } }, { sky: { ...STANDARD.sky, own: [0, 0, 0, 0, 101] } },
    ]
    for (const change of wrong) expect(settingsProblem(having(change)), JSON.stringify(change)).not.toBe(null)
  })
  it('has 10 points for the Tarots, and 0 to 4 of each', () => {
    expect(settingsProblem(having({ tarots: { sun: 2, moon: -2, star: 2, world: -2, fool: 1, tower: -1 } }))).toBe(null)
    expect(settingsProblem(having({ tarots: { sun: 2, moon: -2, star: 2, world: -2, fool: 1, tower: -1, death: 1 } }))).toMatch(/10/)
    expect(settingsProblem(having({ tarots: { sun: 3 } }))).toMatch(/0 to 4/)
    expect(settingsProblem(having({ tarots: { sun: -3 } }))).toMatch(/0 to 4/)
  })
})

describe('what the settings do', () => {
  it('deals as many cards, hands and discards as were chosen', () => {
    const state = begun({ handSize: 11, hands: 6, discards: 5 })
    for (const { hand, handsLeft, discardsLeft } of state.players) expect([hand.length, handsLeft, discardsLeft]).toEqual([11, 6, 5])
    const view = taroker.viewFor(state, 1)
    expect([view.handSize, view.handsPerRound, view.discardsPerRound]).toEqual([11, 6, 5])
    const least = throughAltar(begun({ handSize: 5, hands: 1, discards: 0 }))
    expect(least.players.map(({ hand, handsLeft, discardsLeft }) => [hand.length, handsLeft, discardsLeft])).toEqual(Array(3).fill([5, 1, 0]))
    // A hand is one turn, and the round is over once everyone has had it.
    expect(playRound(least, ['4', '5', '6']).winners).toEqual([2])
  })
  it('still gives one hand in a tiebreak, whatever a round has', () => {
    const tied = playRound(begun({ wins: 1, hands: 2, discards: 6 }), ['9', '9', '2'])
    expect([tied.phase, taroker.viewFor(tied, 0).tiebreakNext]).toEqual(['roundEnd', true])
    const more = next(tied)
    expect(more.inRound).toEqual([0, 1])
    expect(more.players[0]).toMatchObject({ handsLeft: 1, discardsLeft: 0 })
    expect(playRound(more, ['4', '5', '2'])).toMatchObject({ phase: 'gameOver', champions: [1] })
  })
  it.each([1, 9])('takes %i rounds to win', (wins) => {
    let state = begun({ wins, hands: 1 })
    for (let round = 1; round < wins; round++) {
      state = playRound(state, ['9', '5', '5'])
      expect(state.phase).toBe('roundEnd')
      state = next(state)
    }
    expect(playRound(state, ['9', '5', '5'])).toMatchObject({ phase: 'gameOver', champions: [0] })
  })
  it('goes on as it began when it was saved', () => {
    const state = begun({ wins: 5, handSize: 9, hands: 2, burdens: 'rare' })
    const again = next(playRound(JSON.parse(JSON.stringify(state)) as TarokerState, ['4', '5', '6']))
    expect(again.settings).toEqual(state.settings)
    expect(again.players.map(({ hand, handsLeft }) => [hand.length, handsLeft])).toEqual(Array(3).fill([9, 2]))
  })
  it('is known to everyone at the table', () => {
    const state = game({ wins: 5 })
    for (const seat of [0, 1, 2]) expect(taroker.viewFor(state, seat).settings).toEqual(state.settings)
  })
})

describe('the last round', () => {
  const play = (rounds: string[][], change: Partial<GameSettings> = {}) => {
    let state = begun({ lastRound: rounds.length, hands: 1, ...change })
    for (const [i, ranks] of rounds.entries()) state = playRound(i > 0 ? next(state) : state, ranks)
    return state
  }
  it('gives the game to whoever has won the most', () => {
    expect(play([['9', '5', '5'], ['9', '5', '5'], ['5', '9', '5']], { wins: 9 })).toMatchObject({ phase: 'gameOver', champions: [0], winners: [1] })
  })
  it('is shared by those who are level', () => {
    const over = play([['9', '5', '5'], ['5', '5', '9']])
    expect(over).toMatchObject({ phase: 'gameOver', champions: [0, 2] })
    expect(taroker.applyAction(over, { type: 'nextRound' }).ok).toBe(false)
  })
  it('counts that round too', () => {
    const last = { ...begun({ lastRound: 2, hands: 1 }), round: 2, tiebreak: 0 }
    const over = playRound(last, ['9', '5', '5'])
    expect(over).toMatchObject({ phase: 'gameOver', champions: [0] })
  })
  it('comes too late when someone has won enough before', () => {
    expect(play([['9', '5', '5'], ['9', '5', '5']], { wins: 2, lastRound: 20 })).toMatchObject({ phase: 'gameOver', champions: [0], round: 2 })
  })
  it('still plays out a tie at the rounds to win', () => {
    const tied = play([['9', '5', '5'], ['5', '9', '5'], ['9', '9', '5']], { wins: 2 })
    expect(tied.phase).toBe('roundEnd')
    expect(next(tied)).toMatchObject({ tiebreak: 1, inRound: [0, 1] })
  })
})

describe('the Tarot deck', () => {
  const deckOf = (state: TarokerState, seat = 0) => [...state.players[seat].tarots, ...state.players[seat].tarotDeck]
  it('has more and fewer of the ones that were changed, the same for everyone', () => {
    const tarots = { sun: 2, moon: -2, star: 1, world: -1 }
    const state = withThemes(game({ tarots }), 'hexed')
    for (const seat of [0, 1, 2]) {
      const deck = deckOf(state, seat)
      const count = (id: string) => deck.filter((held) => tarotOf(held) === id).length
      expect(['sun', 'moon', 'star', 'world', 'fool'].map(count)).toEqual([4, 0, 3, 1, 2])
      expect(new Set(deck).size).toBe(deck.length)
    }
    expect(missing(state)).toBe(null)
    expect(ordinaryTarots({ tarots })).toHaveLength(44)
  })
  it.each(Object.entries(THEMED_IN_DECK))('with Burdens %s holds %i themed cards', (burdens, count) => {
    const state = game({ burdens: burdens as GameSettings['burdens'] })
    const all = state.phase === 'themes' ? withThemes(state, ...THEMES) : state
    expect(deckOf(all).filter((held) => themeOf(tarotOf(held)))).toHaveLength(count)
    expect(new Set(deckOf(all)).size).toBe(44 + count)
  })
  it('takes no more from a theme than it has', () => {
    for (const [burdens, one, two] of [['rare', 5, 5], ['normal', 8, 10], ['common', 8, 16]] as const) {
      const themed = (state: TarokerState) => deckOf(state).filter((held) => themeOf(tarotOf(held))).length
      expect([themed(withThemes(game({ burdens }), 'fiery')), themed(withThemes(game({ burdens }), 'fiery', 'hexed'))]).toEqual([one, two])
    }
  })
  it('has no themes to choose and nothing about Burdens when those are off', () => {
    const state = game({ burdens: 'off' })
    expect([state.phase, state.round]).toEqual(['rituals', 1])
    for (const { themes, rituals, ritualDeck } of state.players) {
      expect(themes).toEqual([])
      const all = [...rituals, ...ritualDeck]
      expect(RITUAL_IDS.filter((id) => !all.includes(id)).sort((a, b) => a - b)).toEqual([39, 40, 41, 42, 43, 47, 102, 245])
    }
  })
})

describe('Rituals', () => {
  it('have no altar when they are off, alone or all together', () => {
    for (const change of [{ rituals: false }, { ritualsOff: RITUAL_IDS }]) {
      const state = begun(change)
      expect(state).toMatchObject({ phase: 'playing', turn: state.dealer })
      for (const { rituals, ritualDeck, choosing, turns } of state.players) expect([rituals, ritualDeck, choosing, turns <= 1]).toEqual([[], [], null, true])
      expect(next(playRound(state, ['5', '7', '9']))).toMatchObject({ phase: 'playing', round: 2 })
    }
  })
  it('leave out the ones that are switched off', () => {
    const state = begun({ ritualsOff: [85, 90, 58] })
    for (const { rituals, ritualDeck } of state.players) {
      expect([...rituals, ...ritualDeck]).toHaveLength(RITUAL_IDS.length - 3)
      expect([...rituals, ...ritualDeck].some((id) => [85, 90, 58].includes(id))).toBe(false)
    }
  })
  it('give as many to pick from as was chosen, and another number after a lost round', () => {
    const state = begun({ picks: 2, picksAfterLoss: 10, hands: 1 })
    expect(state.players.map(({ rituals }) => rituals.length)).toEqual([2, 2, 2])
    expect(next(playRound(state, ['9', '5', '5'])).players.map(({ rituals }) => rituals.length)).toEqual([2, 10, 10])
    // One is left in the whole game, so there is no second to draw.
    expect(begun({ picks: 4, ritualsOff: RITUAL_IDS.filter((id) => id !== 85) }).players[0].rituals).toEqual([85])
  })
  it.each([
    ['one-by-one', 0, [1, 2, 3, 3]],
    ['one-by-one', 1, [1, 2, 2, 2]],
    ['one-by-one', 2, [1, 1, 1, 1]],
    ['open', 0, [3, 3, 3, 3]],
    ['open', 1, [2, 2, 2, 2]],
    ['open', 2, [1, 1, 1, 1]],
  ] as const)('have places at the altar %s with %i locked', (places, locked, open) => {
    expect([1, 2, 3, 4].map((round) => placesIn({ round, settings: having({ places, locked }) }))).toEqual(open)
    expect(Math.max(...open)).toBe(ALTAR_PLACES - locked)
  })
  it('keep a Sigil at work with only one place open', () => {
    let state = begun({ locked: 2, hands: 1 })
    const sigil = 50
    state = { ...state, players: state.players.map((player, seat) => (seat === 0 ? { ...player, rituals: [sigil], ritualDeck: RITUAL_IDS.filter((id) => id !== sigil) } : player)) }
    state = act(state, { type: 'place', seat: 0, ritual: sigil })
    const later = next(playRound(state, ['9', '5', '5']))
    expect(later.players[0].active.flatMap(partsOf)).toEqual([sigil])
    // It draws one more, and takes the only place.
    expect(later.players[0].rituals).toHaveLength(4)
    const [held] = later.players[0].rituals
    expect(taroker.applyAction(later, { type: 'place', seat: 0, ritual: held })).toMatchObject({ ok: false, reason: 'The altar is full.' })
  })
})

describe('whole games', () => {
  const check = (settings: GameSettings, seats: number, seed: number) => {
    const over = playBotGame(seats, seed, undefined, (state) => {
      const wrong = missing(state)
      if (wrong) throw new Error(`${wrong} with ${JSON.stringify(settings)}`)
    }, undefined, settings)
    const best = Math.max(...over.players.map(({ wins }) => wins))
    expect(over.champions.every((seat) => over.players[seat].wins === best)).toBe(true)
    if (settings.lastRound > 0) expect(over.round).toBeLessThanOrEqual(settings.lastRound)
  }
  it.each(['least', 'most'] as const)('end with every setting at its %s', (at) => {
    const settings = anySettings(1, at)
    expect(settingsProblem(settings)).toBe(null)
    for (const seats of [2, 4]) check(settings, seats, 5 * seats)
  }, 90_000)
  const ends: [string, unknown][] = [...Object.entries(LIMITS).flatMap(([name, both]) => both.map((end): [string, unknown] => [name, end])), ['burdens', 'common'], ['burdens', 'off'], ['rituals', false], ['places', 'open']]
  it.each(ends)('end with only %s changed, to %s', (name, end) => {
    const settings = having({ wins: 2, [name]: end })
    expect(settingsProblem(settings)).toBe(null)
    check(settings, 3, 77)
  }, 90_000)
  it.each([0, 1, 2, 3])('end with any settings, part %i', (part) => {
    for (let i = 0; i < 6; i++) {
      const seed = part * 100 + i
      const settings = anySettings(seed * 7919 + 3)
      expect(settingsProblem(settings)).toBe(null)
      check({ ...settings, wins: Math.min(settings.wins, 4) }, 2 + (seed % 3), seed * 31 + 7)
    }
  }, 90_000)
})
