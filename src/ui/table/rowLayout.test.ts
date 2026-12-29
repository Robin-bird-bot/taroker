import { describe, expect, it } from 'vitest'
import { BIGGEST, FAN, follow, LOW, raisedSize, spread, tallness, type Fanned, type FanState, type Point, type Shown } from './fanLayout'
import { aroundRows, cardAbove, cardInRows, flat, gapInRows, glowInRows, liftOf, placeInRow, rowAbove, rowsFor } from './rowLayout'
import { SHAPES, type Shape } from './screen'

const EVERY_SHAPE = Object.keys(SHAPES) as Shape[]
/** Playing cards, then Tarots. */
const hand = (cards: number, tarots = 0): Shown[] => Array.from({ length: cards + tarots }, (_, i) => ({ picked: false, tall: i >= cards }))
const HANDS = [hand(1), hand(5), hand(7), hand(8, 3), hand(13), hand(12, 5), hand(20)]
const each = EVERY_SHAPE.flatMap((shape) => [1, BIGGEST[shape]].map((scale) => [shape, scale] as const))

describe.each(each)('the hand laid out straight on a %s screen, at %d times its size', (shape, scale) => {
  const screen = SHAPES[shape]
  const lay = (shown: Shown[]) => rowsFor(shape, scale, shown, screen.height)
  const low = (shown: Shown[]): Fanned => ({ size: flat(FAN[shape]), cards: spread(flat(FAN[shape]), shown.length), shown })
  const box = (all: ReturnType<typeof lay>, index: number) => {
    const { x, down } = placeInRow(all, shape, index, { ...all.shown[index], hot: false }, screen)
    return { left: x - all.card / 2, right: x + all.card / 2, low: -down, top: -down + all.card * tallness(all.shown[index]) }
  }

  it('shows every card, none over another, inside the screen', () => {
    for (const shown of HANDS) {
      const all = lay(shown)
      const boxes = shown.map((_, i) => box(all, i))
      for (const [i, a] of boxes.entries()) {
        expect(a.left).toBeGreaterThanOrEqual(-screen.width / 2)
        expect(a.right).toBeLessThanOrEqual(screen.width / 2)
        expect(a.top).toBeLessThanOrEqual(screen.height * 0.62 + 0.01)
        for (const b of boxes.slice(i + 1)) expect(a.right <= b.left || b.right <= a.left || a.top <= b.low || b.top <= a.low).toBe(true)
      }
      // In the player's own order: from left to right, and the first row on top.
      boxes.slice(1).forEach((b, i) => expect(b.left > boxes[i].left || b.low < boxes[i].low).toBe(true))
      expect(all.high).toBeCloseTo(Math.max(...boxes.map(({ top }) => top)), 0)
    }
  })
  it('is one row while the cards stay a good size', () => {
    if (scale === 1) expect(lay(hand(5)).rows).toHaveLength(1)
    expect(lay(hand(20)).rows.length).toBeGreaterThan(1)
    expect(lay(hand(5)).card).toBeLessThanOrEqual(raisedSize(shape, scale).card)
  })
  it('settles at once wherever the mouse is, and finds the card you can see there', () => {
    for (const shown of HANDS) {
      const all = lay(shown)
      const at = (state: FanState, point: Point) => follow(state, cardInRows(low(shown), all, state, point), false)
      for (let x = -screen.width / 2; x <= screen.width / 2; x += 1.1)
        for (let y = 0; y <= all.high + 6; y += 0.9)
          for (const from of [LOW, { raised: true, hot: null }]) {
            const once = at(from, { x, y })
            expect(at(once, { x, y })).toBe(once)
          }
      shown.forEach((_, i) => {
        const { left, right, low: bottom, top } = box(all, i)
        expect(at({ raised: true, hot: null }, { x: (left + right) / 2, y: (bottom + top) / 2 }).hot).toBe(i)
      })
    }
  })
  it('keeps the card being looked at on the screen, at least as large as in the fan', () => {
    for (const shown of HANDS) {
      const all = lay(shown)
      shown.forEach((card, i) => {
        const { x, down, scale: grown } = placeInRow(all, shape, i, { ...card, hot: true }, screen)
        expect(Math.abs(x) + (all.card * grown) / 2).toBeLessThanOrEqual(screen.width / 2 + 0.01)
        expect(-down).toBeGreaterThan(0)
        expect(-down + all.card * tallness(card) * grown).toBeLessThanOrEqual(screen.height)
        expect(all.card * grown).toBeGreaterThanOrEqual(FAN[shape].card - 0.01)
      })
    }
  })
  it('finds the gap nearest a dragged card, and draws the line there', () => {
    const all = lay(hand(20))
    all.rows.forEach(({ from, count, low: bottom }, row) => {
      for (let slot = from; slot <= from + count; slot++) {
        const { x } = glowInRows(all, slot, row)
        expect(gapInRows(all, { x, y: bottom + 2 })).toEqual({ slot, row })
      }
    })
    expect(gapInRows(all, { x: 0, y: all.high + 8 })).toBeNull()
  })
  it('stands the picked cards above the hand, and finds the one under a finger', () => {
    for (const shown of HANDS) {
      const all = lay(shown)
      const picked = shown.slice(0, 7)
      const fanLift = raisedSize(shape, scale).raised - FAN[shape].raised
      for (const [high, lift] of [[all.high, liftOf(shape, all.high)], [raisedSize(shape, scale).raised, fanLift]]) {
        const above = rowAbove(shape, picked.length, true, high, lift)
        expect(above.low).toBeGreaterThan(high)
        picked.forEach((_, i) => expect(cardAbove(above, picked, { x: above.x[i] + above.card / 2 - 0.1, y: above.low + 3 })).toBeGreaterThanOrEqual(i))
        expect(cardAbove(above, picked, { x: 0, y: above.low - 0.5 })).toBeNull()
        expect(Math.abs(above.x[0]) + above.card / 2).toBeLessThanOrEqual(screen.width / 2)
      }
    }
  })
  it('leaves room for the round buttons above it on an upright phone', () => {
    const all = lay(hand(12, 5))
    const { button } = aroundRows(shape, all)
    if (shape === 'upright') expect(button.top - button.size).toBeGreaterThanOrEqual(Math.min(all.high, FAN.upright.raised))
  })
})
