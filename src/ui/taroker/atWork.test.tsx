import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TAROTS } from '../../data'
import { RANKS, SUITS } from '../../engine/cards'
import { taroker } from '../../games/taroker/rules'
import { keyOf } from '../../games/taroker/cards'
import type { Pending, PickOf, RitualId, TarokerState } from '../../games/taroker/state'
import { start } from '../../games/taroker/testing'
import { screenFor } from '../table/screen'
import type { Box } from './layouts/altarPlaces'
import { Choice } from './layouts/Choice'
import { besideRow, rowsFor, skiesFor, twoRows, windowPlace, windowWidth } from './layouts/columns'
import { NOTHING } from './picks'
import { tableData } from './tableData'
import { nextWantOf, WANTS_PLAYER, wantsOf } from './wants'
import { ritualCard } from './words'

/* The window that says which Tarot or Ritual is waiting for you, and what it wants. */

const SCREENS = [[1440, 900], [844, 390], [667, 331], [390, 720], [375, 640]].map(([wide, high]) => screenFor(wide, high))
/** How high it is for a Tarot with three lines, which never asks about more than eight cards, and for a Ritual with two. */
const TAROT = { computer: 12, sideways: 11.2, upright: 12 }
const RITUAL = { computer: 10.4, sideways: 8.4, upright: 10.4 }

const cardBox = ({ x, y }: { x: number; y: number }, wide: number): Box => ({ x: x - wide / 2, y: y - wide * 0.7, wide, high: wide * 1.4 })
const overlaps = (a: Box, b: Box) => a.x < b.x + b.wide && b.x < a.x + a.wide && a.y < b.y + b.high && b.y < a.y + a.high
const asked = (pending: Pending): TarokerState => ({ ...start(), pending })
const dataOf = (state: TarokerState) => tableData(taroker.viewFor(state, 0), NOTHING, [], false)
const pick = (ritual: RitualId, of: PickOf, options: string[], max = 1): Pending => ({ type: 'pick', ritual, seat: 0, of, options, min: max, max })

describe('the window for an item at work', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 13])('covers none of %i cards, on any screen', (count) => {
    for (const screen of SCREENS) {
      const rows = rowsFor(screen, count)
      const window = { x: (screen.width - windowWidth(screen)) / 2, wide: windowWidth(screen), high: (count > 8 ? RITUAL : TAROT)[screen.shape] }
      const cards = rows.at.map((at) => cardBox(at, rows.card))
      const top = windowPlace(screen, window.high, cards)
      expect([screen.shape, screen.height, top >= 0, top + window.high <= screen.height, cards.some((card) => overlaps(card, { ...window, y: top }))]).toEqual([screen.shape, screen.height, true, true, false])
    }
  })
  it('covers no Constellation, none of two rows, and not the card that is turned into another', () => {
    for (const screen of SCREENS) {
      const [four, two] = [rowsFor(screen, 4), twoRows(screen, 8)]
      const aside = besideRow(screen)
      for (const boxes of [skiesFor(screen, 3).boxes, two.at.map((at) => cardBox(at, two.card)), [...four.at.map((at) => cardBox(at, four.card)), cardBox(aside, aside.card)]]) {
        const high = RITUAL[screen.shape]
        const y = windowPlace(screen, high, boxes)
        const window = { x: (screen.width - windowWidth(screen)) / 2, wide: windowWidth(screen), y, high }
        expect([screen.shape, screen.height, boxes.some((box) => overlaps(box, window))]).toEqual([screen.shape, screen.height, false])
      }
    }
  })
  it('says what every Ritual that asks for something wants', () => {
    const state = start()
    const { hand, draw } = state.players[0]
    const questions: Pending[] = [
      ...[58, 79, 80].map((ritual) => pick(ritual, 'ranks', [...RANKS], ritual === 58 ? 3 : 4)), pick(235, 'ranks', ['4', '5']), pick(237, 'ranks', ['4', '9', 'K']),
      pick(57, 'suits', [...SUITS]), pick(217, 'suits', [...SUITS], 2), pick(61, 'hand', hand.map(keyOf)), pick(67, 'hand', hand.slice(0, 2).map(keyOf)), pick(243, 'hand', hand.map(keyOf)),
      pick(62, 'deck', [...draw.slice(0, 4), ...draw.slice(-4)].map(keyOf), 8), pick(69, 'constellations', state.constellationDeck.slice(0, 3)),
      ...[72, 73, 81, 236].map((ritual) => pick(ritual, 'rituals', ['85', '75'])),
    ]
    for (const question of questions) {
      const ritual = (question as Extract<Pending, { type: 'pick' }>).ritual!
      const { choice } = dataOf({ ...state, pending: question })
      expect(choice!.worker).toEqual({ ritual: ritualCard(ritual), name: ritualCard(ritual).name, wants: wantsOf(ritual) })
      expect(wantsOf(ritual)).not.toBe('Choose one')
      const html = renderToStaticMarkup(<Choice choice={choice!} screen={SCREENS[0]} ready onAnswer={() => {}} comesTo={() => null} />)
      expect(html.match(/class="at-work"/g)).toHaveLength(1)
      expect(html).toContain(ritualCard(ritual).art)
    }
    expect(nextWantOf(217)).toBe('Choose the suit it changes into')
  })
  it('says what a Tarot does while it waits', () => {
    const { choice } = dataOf(asked({ type: 'cards', tarot: 'magician', seat: 0, from: 0, count: 4, pick: 'keep-one' }))
    const magician = TAROTS.taroker.find(({ id }) => id === 'magician')!
    expect([choice!.worker.name, choice!.worker.wants]).toEqual([magician.name, magician.full])
  })
  it('is there while you point at a player, and only then', () => {
    const state = asked(pick(83, 'players', ['1', '2']))
    expect([dataOf(state).choice, dataOf(state).aiming!.worker]).toEqual([null, { ritual: ritualCard(83), name: 'Tome of Secrets', wants: WANTS_PLAYER }])
    expect(tableData(taroker.viewFor(state, 1), NOTHING, [], false).aiming).toBe(null)
  })
})
