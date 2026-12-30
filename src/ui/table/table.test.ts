import { describe, expect, it } from 'vitest'
import {
  besideFan, BIGGEST, cardAt, FAN, follow, gapAt, LOW, onButton, pastEnd, placeButton, placeCard, placeGlow, raisedSize, spread,
  type FanButton, type Fanned, type FanSize, type FanState, type Point, type Shown,
} from './fanLayout'
import { inOrder, moveTo, moveToGap } from './order'
import { screenFor, SHAPES, type Shape } from './screen'

const EVERY_SHAPE = Object.keys(SHAPES) as Shape[]
const plain: Shown = { picked: false, tall: false }
const hand = (count: number, picked: number[] = []): Shown[] => Array.from({ length: count }, (_, i) => ({ picked: picked.includes(i), tall: false }))

describe('screen shapes', () => {
  it.each([
    [1440, 900, 'computer'],
    [1024, 600, 'computer'],
    [844, 390, 'sideways'],
    [667, 331, 'sideways'],
    [390, 720, 'upright'],
    [375, 640, 'upright'],
    [768, 1024, 'upright'],
  ])('%i x %i is %s, and the layout fits inside it', (width, height, shape) => {
    const screen = screenFor(width, height)
    expect(screen.shape).toBe(shape)
    expect(screen.width * screen.u).toBeLessThanOrEqual(width + 0.001)
    expect(screen.height).toBeGreaterThanOrEqual(SHAPES[screen.shape].height - 0.001)
  })
})

const fanned = (size: FanSize, all: Shown[], offset = 0): Fanned => {
  const cards = spread(size, all.length, offset)
  return { size, cards, shown: all.slice(cards.before, cards.before + cards.count) }
}

/** Every shape with the raised fan at its normal size, and as big as it goes. */
const FANS = EVERY_SHAPE.flatMap((shape) => [1, BIGGEST[shape]].map((scale) => [shape, scale] as const))

describe.each(FANS)('the fan on a %s screen, at %d times its size', (shape, scale) => {
  const low = FAN[shape]
  const size = raisedSize(shape, scale)
  const { width } = SHAPES[shape]
  const at = (all: Shown[], state: FanState, point: Point) => follow(state, cardAt(fanned(low, all), fanned(size, all), state, point), false)
  const points = (): Point[] => {
    const all: Point[] = []
    for (let x = -width / 2; x <= width / 2; x += 0.9) for (let y = 0; y <= size.raised + 8; y += 0.7) all.push({ x, y })
    return all
  }

  it('settles at once wherever the mouse is, so nothing flickers', () => {
    for (const count of [1, 2, 7, 13, 20]) {
      for (const picked of [[], [0], [count - 1], [0, 1, 2]]) {
        const shown = hand(count, picked)
        for (const point of points()) {
          for (const from of [LOW, { raised: true, hot: null }, { raised: true, hot: 0 }]) {
            const once = at(shown, from, point)
            const twice = at(shown, once, point)
            // A message for each of these many points would take longer than the check itself.
            if (twice !== once) expect(twice, `${count} cards at ${point.x}, ${point.y}`).toBe(once)
          }
        }
      }
    }
  })

  it('finds the card you can see at a point, lean included', () => {
    const cards = spread(size, 7)
    const shown = hand(7, [2, 5])
    /** The topmost drawn card with the point inside it. */
    const drawnAt = ({ x, y }: Point) => {
      for (let i = cards.count - 1; i >= 0; i--) {
        const place = placeCard(size, cards, i, { ...shown[i], hot: false, raised: true }, width)
        const [dx, dy] = [x - place.x, y + place.down]
        const across = dx * Math.cos(place.angle) - dy * Math.sin(place.angle)
        const up = dx * Math.sin(place.angle) + dy * Math.cos(place.angle)
        if (Math.abs(across) <= size.card / 2 && up >= 0 && up <= size.card * 1.4) return i
      }
      return null
    }
    let checked = 0
    for (const point of points()) {
      const drawn = drawnAt(point)
      if (drawn === null) continue
      expect(cardAt(fanned(low, shown), fanned(size, shown), { raised: true, hot: null }, point), `${point.x}, ${point.y}`).toBe(drawn)
      checked++
    }
    expect(checked).toBeGreaterThan(200)
  })

  it('never lets a picked card cover the corner of the card to its right', () => {
    const cards = spread(size, 7)
    for (let i = 0; i < 6; i++) {
      const next = placeCard(size, cards, i + 1, { ...plain, hot: false, raised: true }, width)
      // The next card is in front, and its own number is in its top left corner.
      const [across, up] = [1 - size.card / 2, size.card * 1.4 - 2]
      const corner = {
        x: next.x + across * Math.cos(next.angle) + up * Math.sin(next.angle),
        y: -next.down - across * Math.sin(next.angle) + up * Math.cos(next.angle),
      }
      const shown = hand(7, [i])
      expect(cardAt(fanned(low, shown), fanned(size, shown), { raised: true, hot: null }, corner)).toBe(i + 1)
    }
  })

  it('keeps the card being looked at on the screen', () => {
    for (const tall of [false, true]) {
      const cards = spread(size, 13)
      for (let i = 0; i < cards.count; i++) {
        const { x, scale } = placeCard(size, cards, i, { picked: true, tall, hot: true, raised: true }, width)
        expect(Math.abs(x) + (size.card * scale) / 2).toBeLessThanOrEqual(width / 2 + 0.001)
      }
    }
  })

  it('moves cards closer first, then shows part of the hand and says how many are left out', () => {
    expect(spread(size, 3)).toMatchObject({ count: 3, before: 0, after: 0, gap: size.gap })
    const ten = spread(size, 10)
    expect(ten.gap).toBeLessThan(size.gap)
    const many = spread(size, 20)
    expect(many.count).toBeLessThan(20)
    expect(many.gap).toBeGreaterThanOrEqual(size.closest)
    expect(many.count + many.after).toBe(20)
    expect(spread(size, 20, 99)).toMatchObject({ after: 0, before: 20 - many.count })
    expect(many.half * 2).toBeLessThanOrEqual(size.widest + 0.001)
  })

  it('keeps every round button off the numbers of the cards', () => {
    for (const total of [1, 4, 7, 12, 20]) {
      const cards = spread(size, total)
      const screen = { width, height: SHAPES[shape].height }
      for (const [side, row] of [[-1, 0], [-1, 1], [-1, 2], [1, 0], [1, 1]] as const) {
        const { left, top } = placeButton(size, shape, cards.half, { id: '', side, row }, screen)
        for (const shown of [hand(cards.count), hand(cards.count, [0])]) {
          for (let i = 0; i < cards.count; i++) {
            const place = placeCard(size, cards, i, { ...shown[i], hot: false, raised: true }, width)
            // The middle of the number in the card's top left corner.
            const [across, up] = [size.card * 0.13 - size.card / 2, size.card * 1.25]
            const x = width / 2 + place.x + across * Math.cos(place.angle) + up * Math.sin(place.angle)
            const y = screen.height + place.down + across * Math.sin(place.angle) - up * Math.cos(place.angle)
            const covered = x > left && x < left + size.button.size && y > top && y < top + size.button.size
            expect(covered, `card ${i + 1} of ${total}, button ${side} ${row}`).toBe(false)
          }
        }
      }
    }
  })

  it('glows at the edge of the card nearest the pointer, and that is where the card lands', () => {
    const letters = Array.from({ length: 25 }, (_, i) => String.fromCharCode(97 + i))
    for (const total of [2, 3, 7, 12, 25]) {
      const ids = letters.slice(0, total)
      for (const offset of [0, 4, 99]) {
        const fan = fanned(size, hand(total), offset)
        const { before, count } = fan.cards
        const visible = ids.slice(before, before + count)
        for (let x = -width / 2; x <= width / 2; x += 0.7) {
          const slot = gapAt(fan, { x, y: 10 })!
          expect(slot).toBeGreaterThanOrEqual(0)
          expect(slot).toBeLessThanOrEqual(count)
          for (const id of ids) {
            const after = moveToGap(ids, id, visible[slot] ?? null, visible.at(-1)!)
            expect([...after].sort()).toEqual(ids)
            const others = (list: string[]) => list.filter((other) => other !== id)
            expect(others(after)).toEqual(others(ids))
            // The card that comes right after it is the one the line was in front of.
            if (visible[slot] && visible[slot] !== id) expect(after[after.indexOf(id) + 1]).toBe(visible[slot])
            if (!visible[slot] && visible.at(-1) !== id) expect(after[after.indexOf(id) - 1]).toBe(visible.at(-1))
          }
        }
        // The line runs from left to right, once for every gap, always on the screen.
        const lines = Array.from({ length: count + 1 }, (_, slot) => {
          const { x, angle, along } = placeGlow(fan, slot)
          return x + along * Math.cos(angle)
        })
        expect([...lines].sort((a, b) => a - b)).toEqual(lines)
        expect(Math.max(...lines.map(Math.abs))).toBeLessThan(width / 2)
      }
    }
  })
  it('leaves a card where it was when it is let go of well above the fan', () => {
    const fan = fanned(size, hand(7))
    expect(gapAt(fan, { x: 0, y: size.raised + 10 })).toBeNull()
    expect(gapAt(fan, { x: 0, y: size.raised })).not.toBeNull()
  })
  it('moves a long hand along only when a card is held at an end that hides more', () => {
    const [start, middle, end] = [0, 5, 99].map((offset) => spread(size, 25, offset))
    expect([pastEnd(start, -99), pastEnd(start, 0), pastEnd(start, 99)]).toEqual([0, 0, 1])
    expect([pastEnd(middle, -99), pastEnd(middle, 0), pastEnd(middle, 99)]).toEqual([-1, 0, 1])
    expect([pastEnd(end, -99), pastEnd(end, 0), pastEnd(end, 99)]).toEqual([-1, 0, 0])
    const all = spread(size, 7)
    expect([pastEnd(all, -99), pastEnd(all, 99)]).toEqual([0, 0])
  })
  it('stays raised while the mouse crosses to a round button', () => {
    const buttons: FanButton[] = [
      { id: 'playing', side: -1, row: 0 }, { id: 'sort', side: -1, row: 1 }, { id: 'before', side: -1, row: 2 },
      { id: 'special', side: 1, row: 0 }, { id: 'after', side: 1, row: 1 },
    ]
    const reach = spread(size, 9).half
    const screen = { width, height: SHAPES[shape].height }
    for (const button of buttons) {
      const { left, top } = placeButton(size, shape, reach, button, screen)
      const middle = { x: left + size.button.size / 2 - width / 2, y: screen.height - top - size.button.size / 2 }
      expect(onButton(size, shape, reach, buttons, middle, width)).toBe(true)
      if (shape !== 'upright' || button.row === 0) expect(besideFan(size, shape, reach, buttons, middle, width)).toBe(true)
      expect(Math.abs(middle.x) + size.button.size / 2).toBeLessThanOrEqual(width / 2)
    }
    expect(follow({ raised: true, hot: 3 }, null, true)).toEqual({ raised: true, hot: null })
    expect(follow(LOW, null, true)).toBe(LOW)
    // With no buttons there, the space beside the fan is just the table.
    expect(besideFan(size, shape, reach, [], { x: reach + 1, y: 2 }, width)).toBe(false)
  })
})

describe('the order of a hand', () => {
  const held = (names: string) => names.split(' ').filter(Boolean).map((id) => ({ id, special: id === id.toUpperCase() }))
  const ids = (order: string, cards: string) => inOrder(order.split(' '), held(cards)).map((card) => card.id).join(' ')
  it.each([
    ['', 'a b c', 'a b c', 'as dealt before anything is moved'],
    ['c a b', 'a b c', 'c a b', 'as kept'],
    ['c a b', 'b c d e', 'c b d e', 'gone cards leave no gap and new ones join the end'],
    ['c X a Y', 'a c d X Y Z', 'c X a d Y Z', 'new cards join after the last playing card, new Tarots after everything'],
    ['X Y', 'a X Y', 'a X Y', 'with no playing cards left, new ones come first'],
  ])('%s holding %s is %s: %s', (order, cards, expected) => {
    expect(ids(order, cards)).toBe(expected)
  })
  it('moving a card shifts the ones in between, and never loses any', () => {
    const list = ['a', 'b', 'c', 'd']
    expect(moveTo(list, 'a', 'c')).toEqual(['b', 'c', 'a', 'd'])
    expect(moveTo(list, 'd', 'b')).toEqual(['a', 'd', 'b', 'c'])
    expect(moveTo(list, 'b', 'b')).toEqual(list)
    expect(moveTo(list, 'z', 'b')).toEqual(list)
  })
})
