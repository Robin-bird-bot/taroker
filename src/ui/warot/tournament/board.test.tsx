import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { nameOf } from '../../../engine/people'
import { createTournament, roundId, tournament, type TournamentState, type TournamentView } from '../../../games/warot/tournament'
import { CARDS_ONLY } from '../../../games/warot/settings'
import { playBotTournament } from '../../../games/warot/tournamentBots'
import { isComputerAt, mySeat, personAt, sitDown } from '../../table/people'
import { screenFor } from '../../table/screen'
import { perkInfo, perkTitle } from '../info'
import { boardSizes, Picture } from './Board'
import { boardBefore, boardOf, isOutOf, orderOf, type BoardRow } from './boardData'

const people = ['Robin', 'Sam', '', 'Kim', 'Alex', 'Jo', 'Maximilian', 'Noor'].map((name, i) => ({ name, character: i + 5, color: i, away: null, inCardColors: false }))
const row = (wins: number, cards: number, more: Partial<BoardRow> = {}): BoardRow => ({ wins, losses: 0, cards, tarots: [], doing: null, isOut: cards === 0, ...more })
const SCREENS = [[1440, 900], [844, 390], [667, 331], [390, 720], [375, 640]] as const

/** A whole tournament between computer players, as one of them sees it. */
function seen(count: number, seed: number, you = 0): TournamentView[] {
  const views: TournamentView[] = []
  playBotTournament(count, seed, (state) => views.push(tournament.viewFor(state, you)), CARDS_ONLY)
  return views
}
/** The first tournament of these where something like this is seen. */
function findSeen(count: number, wanted: (view: TournamentView) => boolean): TournamentView {
  for (let seed = 1; seed < 40; seed++) {
    const view = seen(count, seed).find(wanted)
    if (view) return view
  }
  throw new Error('Never seen')
}
const isFighting = (each: TournamentView) => each.stage === 'waiting' && each.round === 1 && each.rows[2].doing === 'fighting'
const draw = (view: TournamentView, [width, height]: readonly [number, number] = SCREENS[0]) =>
  renderToStaticMarkup(
    <Picture board={boardOf(view)} you={view.you} people={people} screen={screenFor(width, height)} isArmed={view.stage !== 'waiting'} onGoOn={() => {}} onWatch={() => {}} onTarots={() => {}} onMenu={() => {}} />,
  )

beforeAll(() => sitDown(people, 0))
afterAll(() => sitDown(null))

describe('the board of a tournament', () => {
  it('has whoever is out last, then goes by rounds won, then by rounds lost, then by cards left', () => {
    expect(orderOf([row(1, 12), row(3, 0), row(2, 4), row(1, 15)])).toEqual([2, 3, 0, 1])
    expect(orderOf([row(1, 30, { losses: 2 }), row(1, 5, { losses: 1 }), row(1, 9, { losses: 1 }), row(0, 30)])).toEqual([2, 1, 0, 3])
    // As they sit, if nothing is different.
    expect(orderOf([row(0, 30), row(0, 30), row(0, 30)])).toEqual([0, 1, 2])
  })
  it('shows who meets whom, with yours first and you on the left', () => {
    const view = { you: 3, stage: 'meeting', round: 2, rows: [], pairs: [[0, 1], [2, 3]], champion: null } as unknown as TournamentView
    expect(boardOf(view).pairs.map(({ seats }) => seats)).toEqual([[3, 2], [0, 1]])
    // Nobody is asked to click while others play.
    const waits = findSeen(4, isFighting)
    expect(draw(waits)).not.toContain('to continue')
    // Only what still goes on is there while you wait, and can be looked into.
    expect(boardOf(waits).pairs).toEqual([{ seats: [2, 3], isPlaying: true, watch: roundId(1, 1) }])
    expect(draw(waits)).toContain('Watch')
    for (const stage of ['meeting', 'over']) expect(draw(seen(4, 1).findLast((each) => each.stage === stage)!)).not.toContain('Watch')
  })
  it('has a sign for what everybody is doing, for as long as you wait', () => {
    const signs = (view: TournamentView) => [...draw(view).matchAll(/class="doing (\w+)/g)].map(([, what]) => what)
    const views = seen(4, 1)
    const waits = findSeen(4, isFighting)
    expect(signs(waits).slice(2)).toEqual(['fighting', 'fighting'])
    const picks = findSeen(4, (each) => each.stage === 'waiting' && each.round === 1 && each.rows.some(({ doing }) => doing === 'choosing') && each.rows[2].doing !== 'fighting')
    expect(signs(picks)).toContain('choosing')
    // Nobody waits for anybody when it is known who meets whom, or when it is over.
    for (const stage of ['meeting', 'over']) expect(signs(views.findLast((each) => each.stage === stage)!)).toEqual([])
    // Whoever is out does nothing any more.
    expect(signs({ ...waits, rows: waits.rows.with(3, { ...waits.rows[3], cards: 0, doing: 'ready' }) })).toHaveLength(3)
  })
  it('has the Reaper there like anyone else, but without a row', () => {
    const view = seen(3, 1, 2).find(({ stage }) => stage === 'meeting')!
    const html = draw(view)
    const text = html.replace(/<[^>]*>/g, ' ').replace(/ +/g, ' ')
    expect(text).toContain('You vs The Reaper Robin vs Sam')
    expect(html).toContain('22-reaper.png')
    expect(html.match(/data-row/g)).toHaveLength(3)
  })
  it('has room for five: three pairs in one line, and the Reaper in one of them', () => {
    const view = seen(5, 1).find(({ stage }) => stage === 'meeting')!
    for (const size of SCREENS) {
      const html = draw(view, size)
      expect([html.match(/data-row/g)?.length, html.match(/class="meet /g)?.length, html.includes('class="board') && html.includes(' many ')]).toEqual([5, 3, true])
      expect(html).toContain('22-reaper.png')
    }
    expect(draw(seen(4, 1).find(({ stage }) => stage === 'meeting')!)).not.toContain(' many ')
  })
  it('has room for six to eight: up to four pairs, and no perks beside the Tarots on a phone', () => {
    for (const count of [6, 7, 8]) {
      const view = seen(count, 11).find(({ stage }) => stage === 'meeting')!
      for (const size of SCREENS) {
        const html = draw(view, size)
        expect([html.match(/data-row/g)?.length, html.match(/class="meet /g)?.length, html.includes('22-reaper.png')]).toEqual([count, Math.ceil(count / 2), count === 7])
        expect(html.includes('board-perks')).toBe(size[0] === 1440)
      }
    }
  })
  it('counts up from nothing before the first round, and from what you saw last after that', () => {
    const [, first] = seen(4, 2).filter(({ stage }) => stage !== 'tarot')
    const now = boardOf(first)
    expect(boardBefore(now, null).rows.map(({ wins, cards, isOut }) => [wins, cards, isOut])).toEqual(Array(4).fill([0, 0, false]))
    const last = [{ wins: 2, losses: 0, cards: 9 }, { wins: 0, losses: 1, cards: 3 }, { wins: 1, losses: 1, cards: 0 }, { wins: 0, losses: 1, cards: 8 }]
    const before = boardBefore({ ...now, round: 4 }, last)
    expect(before).toMatchObject({ order: [0, 3, 1, 2], pairs: [], isComing: true })
    expect(before.rows.map(({ isOut }) => isOut)).toEqual([false, false, true, false])
    // Somebody who comes back later has seen nothing, and finds it as it is.
    expect(boardBefore({ ...now, round: 4 }, null).rows.map(({ cards }) => cards)).toEqual(now.rows.map(({ cards }) => cards))
  })
  it('shows rounds won and lost, and each Tarot with its perks beside it', () => {
    const view = seen(4, 2).findLast(({ stage, rows }) => stage === 'meeting' && rows.every(({ cards }) => cards > 0))!
    const html = draw(view)
    for (const { wins, losses, tarots } of view.rows) {
      expect(html).toContain(`${wins} rounds won, ${losses} lost, `)
      for (const { id, perks } of tarots) {
        expect(html).toContain(`data-tarot="${id}"`)
        for (const perk of perks) if (perk) expect(html).toContain(perkTitle(perkInfo(perk)))
      }
    }
    expect(view.rows.some(({ tarots }) => tarots.some(({ perks }) => perks.some(Boolean)))).toBe(true)
    expect(view.rows.reduce((sum, { wins, losses }) => sum + wins - losses, 0)).toBe(0)
    // As one pair: won, a line, lost.
    expect(html.match(/<b data-number="wins">\d+<\/b><i><\/i><b data-number="losses">\d+<\/b>/g)).toHaveLength(4)
  })
  it('only calls somebody out once their round is over', () => {
    for (const view of seen(4, 3)) {
      const { rows, stage } = boardOf(view)
      rows.forEach(({ isOut, cards }, seat) => {
        if (isOut) expect([cards, view.rows[seat].doing]).toEqual([0, 'ready'])
        if (stage !== 'waiting') expect(isOut).toBe(cards === 0)
      })
    }
  })
  it('says who won, with a crown on their row', () => {
    for (let seed = 1; seed < 12; seed++) {
      const view = seen(3, seed).at(-1)!
      expect(view.stage).toBe('over')
      const html = draw(view)
      const title = html.match(/<h2>(.*?)<\/h2>/)?.[1]
      expect(title).toBe(view.champion === null ? 'A draw' : view.champion === 0 ? 'You won' : `${nameOf(people[view.champion])} won`)
      expect(html.match(/board-row [^"]*won"/g)?.length ?? 0).toBe(view.champion === null ? 0 : 1)
      expect(html).toContain('>Out</b>')
      expect(html).toContain('to continue')
      expect(html).not.toContain('class="meets"')
    }
  })
  it('has place for everybody on every screen: the rows end above what is below them, and the Tarots can be told apart', () => {
    for (const [width, height] of SCREENS) {
      const screen = screenFor(width, height)
      for (const count of [3, 4, 5, 6, 7, 8]) {
        const { top, step, tall, tarot, sign, isMany, isLow, lines } = boardSizes(screen, count)
        expect(top + step * (lines - 1) + tall).toBeLessThan(screen.height - 9)
        expect(tarot * screen.u).toBeGreaterThan(isMany ? 14 : 18)
        expect(isMany).toBe(count >= 5)
        // From six on a phone has no perks beside the Tarots: a tap opens them.
        expect(isLow).toBe(count > 5 && screen.shape !== 'computer')
        if (isLow) continue
        // Three perks are not higher than the Tarot they lie beside, and can still be read.
        expect(sign * 3).toBeLessThan(tarot * 1.65)
        expect(sign * screen.u).toBeGreaterThan(isMany ? 7 : 9)
      }
    }
  })
  it('shows whose connection is gone, but not that somebody who is out has left', () => {
    const gone = people.map((person) => ({ ...person, away: 'played' as const }))
    const view = findSeen(3, (each) => each.rows.some((_, seat) => boardOf(each).rows[seat].isOut) && boardOf(each).rows.some(({ isOut }) => !isOut))
    const html = renderToStaticMarkup(<Picture board={boardOf(view)} you={view.you} people={gone} screen={screenFor(1440, 900)} isArmed onGoOn={() => {}} onWatch={() => {}} onTarots={() => {}} onMenu={() => {}} />)
    expect(html.match(/The computer plays for them/g)?.length).toBe(boardOf(view).rows.filter(({ isOut }) => !isOut).length)
  })
  it('knows that you are out, and not only between two hands of cards', () => {
    // Any tournament that goes on without you.
    const views = Array.from({ length: 12 }, (_, seed) => seed + 1).map((seed) => seen(4, seed)).find((each) => each.some((view) => isOutOf(view) && view.stage !== 'over'))!
    const first = views.findIndex(isOutOf)
    expect(first).toBeGreaterThan(0)
    for (const view of views.slice(first)) if (view.stage !== 'over') expect([isOutOf(view), view.duel]).toEqual([true, null])
    expect(isOutOf({ phase: 'playing' })).toBe(false)
  })
  it('never says anything a player may not know', () => {
    const view = tournament.viewFor(createTournament(['', '', '', ''], 4) as TournamentState, 1)
    expect(Object.keys(boardOf(view).rows[0]).sort()).toEqual(['cards', 'doing', 'isOut', 'losses', 'tarots', 'wins'])
  })
})

describe('who is at your table in a tournament', () => {
  it('is only the two who play each other, in the order of their round', () => {
    sitDown(people, 3, [1, 3])
    expect([personAt(0).name, personAt(1).name, mySeat()]).toEqual(['Sam', 'Kim', 1])
    sitDown(people, 3)
    expect([personAt(0).name, mySeat()]).toEqual(['Robin', 3])
    // The seat behind everybody else's.
    sitDown(people.slice(0, 3), 2, [2, 3])
    expect([personAt(0).name, personAt(1), mySeat(), isComputerAt(1)]).toEqual(['', expect.objectContaining({ name: 'The Reaper', character: 22 }), 0, true])
    sitDown(people, 0)
  })
})
