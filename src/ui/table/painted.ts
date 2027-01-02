import { useSyncExternalStore } from 'react'
import { asset } from '../assets'
import { onlySlots, OUTLINE, ownColors, paints, squareColors, type Looks } from './looks'

/*
 * Paints portraits in colours that are not on the big sheets. skins.png holds for every point of a character the number
 * of its colour, ten times over so that a browser which blurs what is read from a picture a little does no harm: 250 is
 * the outline and 0 is nothing. The four rows of the table portrait come first, and the square one below them.
 */

export const STRIP = { wide: 102, tall: 4 * 88 }
export const SQUARE = 48
const AROUND = 25

/** What the numbers of a picture look like in these colours. Without a colour a point stays empty. */
export function fill(numbers: ArrayLike<number>, colors: readonly (readonly number[] | null)[], outline: readonly number[] | null = OUTLINE): Uint8ClampedArray<ArrayBuffer> {
  const points = new Uint8ClampedArray(numbers.length * 4)
  for (let i = 0; i < numbers.length; i++) {
    const color = numbers[i] === AROUND ? outline : numbers[i] ? colors[numbers[i] - 1] : null
    if (color) points.set([...color, 255], i * 4)
  }
  return points
}

type Which = 'strip' | 'square'
const SIZE = { strip: [STRIP.wide, STRIP.tall], square: [SQUARE, SQUARE] } as const
function brush(which: Which) {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = SIZE[which]
  return { canvas, context: canvas.getContext('2d', { willReadFrequently: true })! }
}

let sheet: HTMLImageElement | null = null
let isReady = false
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
const ready = () => isReady

const numbers = new Map<string, Uint8Array>()
function numbersOf(character: number, which: Which): Uint8Array {
  const key = `${character} ${which}`
  const known = numbers.get(key)
  if (known) return known
  const { context } = brush(which)
  const [wide, tall] = SIZE[which]
  context.drawImage(sheet!, character * STRIP.wide, which === 'strip' ? 0 : STRIP.tall, wide, tall, 0, 0, wide, tall)
  const { data } = context.getImageData(0, 0, wide, tall)
  const read = Uint8Array.from({ length: wide * tall }, (_, i) => Math.round(data[i * 4] / 10))
  numbers.set(key, read)
  return read
}

/** Which points of a character are drawn at all: its four rows, one below the other. Null while that is not known (yet). */
export const shapeOf = (character: number): Uint8Array | null => (isReady ? numbersOf(character, 'strip') : null)

/** Pictures that were painted, by whom and in what. */
const kept = new Map<string, string>()
const MOST_KEPT = 400
function paint(key: string, character: number, which: Which, colors: readonly (readonly number[] | null)[], outline?: null): string {
  const known = kept.get(key)
  if (known) return known
  const { canvas, context } = brush(which)
  context.putImageData(new ImageData(fill(numbersOf(character, which), colors, outline), canvas.width, canvas.height), 0, 0)
  const picture = canvas.toDataURL()
  if (kept.size >= MOST_KEPT) kept.clear()
  kept.set(key, picture)
  return picture
}

/** The picture of somebody who wears colours of their own. Null: they have one of the looks on the big sheets, or it cannot be painted (yet). */
export function painted(person: Looks, which: Which): string | null {
  const colors = isReady ? (which === 'square' ? squareColors : ownColors)(person) : null
  return colors && paint(`${person.character} ${which} ${colors}`, person.character, which, paints(person.character, colors))
}
export function usePainted(person: Looks, which: Which): string | null {
  useSyncExternalStore(subscribe, ready, () => false)
  return painted(person, which)
}
/** Some of the five parts of a picture in white, and nothing of the rest. */
export const paintedParts = (character: number, slots: readonly number[], which: Which = 'strip'): string | null =>
  isReady ? paint(`${character} ${which} only ${slots}`, character, which, onlySlots(character, slots), null) : null

/** Some browsers give back something made up when a page reads a picture. Then everybody keeps the look of their player colour. */
const canBeRead = () => numbersOf(1, 'square').every((number) => number === AROUND || number <= paints(1, ownColors({ character: 1, color: 0, wears: 0 })!).length)

if (typeof Image !== 'undefined') {
  sheet = new Image()
  sheet.onload = () => {
    isReady = canBeRead()
    listeners.forEach((listener) => listener())
  }
  sheet.src = asset('art/portraits/skins.png')
}
