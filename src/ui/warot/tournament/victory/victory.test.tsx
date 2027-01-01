import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { WATCHER } from '../../../../engine/turns'
import { createTournament, tournament, type TournamentState } from '../../../../games/warot/tournament'
import { playBotTournament } from '../../../../games/warot/tournamentBots'
import { sitDown } from '../../../table/people'
import { screenFor } from '../../../table/screen'
import { boardOf, type BoardInfo } from '../boardData'
import { NOTES, victoryPlaces } from './places'
import { Victory } from './Victory'

const SCREENS = [[1440, 900], [844, 390], [667, 331], [390, 720], [375, 640]] as const
const people = ['Robin', 'Sam', '', 'Kim', 'Alex', 'Jo', 'Maximilian', 'Noor'].map((name, i) => ({ name, character: i + 5, color: i, away: null, inCardColors: false }))
beforeAll(() => sitDown(people, 0))
afterAll(() => sitDown(null))

/** A tournament between computer players, as it ended. */
function ended(count: number, seed = 1): TournamentState {
  let last = createTournament(people.slice(0, count).map(({ name }) => name), seed)
  playBotTournament(count, seed, (state) => (last = state))
  return last
}
const draw = (board: BoardInfo & { champion: number }, you: number, goesOn = false) =>
  renderToStaticMarkup(<Victory board={board} you={you} people={people} screen={screenFor(1440, 900)} goesOn={goesOn} onDone={() => {}} />)

describe('where everything stands at the end of a tournament', () => {
  const sizes = SCREENS.flatMap(([width, height]) => Array.from({ length: 7 }, (_, i) => ({ width, height, others: i + 1 })))
  it.each(sizes)('keeps $others swords apart and on the screen at $width x $height', ({ width, height, others }) => {
    const screen = screenFor(width, height)
    const places = victoryPlaces(screen, others, 3, 'Maximilian won'.length)
    const letters = 10
    const text = places.score * 2 + 1.2
    const swords = places.swords.map(({ middle, top, tall }) => {
      const half = (places.name(letters) * letters * 0.54) / 2
      return { left: middle - half, right: middle + half, top, bottom: top + tall + text }
    })
    for (const [i, one] of swords.entries()) {
      expect(one.left).toBeGreaterThanOrEqual(0)
      expect(one.right).toBeLessThanOrEqual(screen.full)
      expect(one.top).toBeGreaterThan(0)
      expect(one.bottom).toBeLessThanOrEqual(screen.height)
      for (const two of swords.slice(i + 1)) expect(one.right <= two.left || two.right <= one.left || one.bottom <= two.top || two.bottom <= one.top, `${i}`).toBe(true)
      // The winner's name and score are in the middle: beside them on a wide screen, above them on a tall one.
      const half = (places.won.size * 'Maximilian won'.length * 0.54) / 2
      if (screen.shape === 'upright') expect(one.top).toBeGreaterThan(places.won.top + places.won.size)
      else expect(one.right <= screen.full / 2 - half || one.left >= screen.full / 2 + half).toBe(true)
    }
  })
  it('rolls every banner down on a note of the trumpets', () => {
    for (const [width, height] of SCREENS) for (const { rolls } of victoryPlaces(screenFor(width, height), 3, 3, 9).banners) expect(NOTES).toContain(rolls)
  })
})

describe('the end of a tournament', () => {
  const { state, champion } = Array.from({ length: 20 }, (_, seed) => {
    const state = ended(5, seed)
    return { state, champion: tournament.viewFor(state, 0).champion }
  }).find((each) => each.champion !== null)!
  const boardFor = (you: number) => ({ ...boardOf(tournament.viewFor(state, you)), champion: champion! })

  it('has the winner, and a sword for everybody else with their name and their rounds', () => {
    const someoneElse = (champion! + 1) % 5
    const html = draw(boardFor(someoneElse), someoneElse)
    expect([...html.matchAll(/data-sword="(\d)"/g)].map(([, seat]) => Number(seat)).sort()).toEqual([0, 1, 2, 3, 4].filter((seat) => seat !== champion))
    expect(html).toContain(' won the tournament"')
    expect(html).not.toContain('You won')
    expect(html).toContain('>You</b>')
  })
  it('says that you won, if it was you', () => {
    expect(draw(boardFor(champion!), champion!)).toContain('You won')
  })
  it('puts whoever did best nearest to the middle', () => {
    const board = boardFor(0)
    const wins = [...draw(board, 0).matchAll(/data-sword="(\d)"/g)].map(([, seat]) => board.rows[Number(seat)].wins)
    expect(wins).toEqual([...wins].sort((a, b) => b - a))
  })
  it('belongs to nobody for whoever only watches', () => {
    const html = draw(boardFor(WATCHER), WATCHER, true)
    expect(html).not.toMatch(/You won|>You</)
    expect(html).not.toContain('to continue')
  })
})
