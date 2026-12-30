import type { Screen, Shape } from '../../table/screen'
import type { Box } from './altarPlaces'

/*
 * The ritual circle: everyone sits round it while the last players choose their Rituals, and sees what each one picked. In units. The same numbers
 * are used to draw it and to animate it. See "Rituals: places, drawing, and the window" in docs/TABLES.md.
 */

type At = [x: number, y: number]
interface Ring {
  /** The middle of the circle and how wide it is. Its picture is 184 by 104 pixels. */
  middle: At
  wide: number
  portal: number
  /** How large a Ritual is as it comes out, and beside its player. */
  shown: number
  item: number
  portrait: number
  left: At
  top: At
  right: At
  you: At
}
const RINGS: Record<Shape, Ring> = {
  computer: { middle: [72, 39], wide: 82, portal: 19, shown: 15, item: 7.6, portrait: 9, left: [17, 35], top: [72, 8.5], right: [127, 35], you: [72, 65.5] },
  sideways: { middle: [54, 22.6], wide: 45, portal: 11.5, shown: 10, item: 4.8, portrait: 5.6, left: [14.5, 21], top: [54, 5.6], right: [93.5, 21], you: [54, 37.6] },
  upright: { middle: [26, 58], wide: 49, portal: 14, shown: 12.4, item: 6, portrait: 7, left: [11.5, 33], top: [26, 13], right: [40.5, 33], you: [26, 82] },
}
/** How high an upright screen is that these fit exactly. On another one they move closer together or further apart. */
const HIGH = 112

export interface CircleLayout {
  circle: Box
  portal: Box
  shown: number
  item: number
  portrait: number
  you: At
  /** The others, in turn order after you. When four of them are here, you only watch, and the last sits where you would. */
  others: At[]
}

export function circleLayout({ shape, height }: Pick<Screen, 'shape' | 'height'>, others: number): CircleLayout {
  const ring = RINGS[shape]
  const k = shape === 'upright' ? Math.min(1.15, height / HIGH) : 1
  const at = ([x, y]: At): At => [x, y * k]
  const [x, y] = at(ring.middle)
  const { wide, portal, shown, item, portrait, left, top, right, you } = ring
  const high = (wide * 104) / 184
  const seats = others === 1 ? [top] : others === 2 ? [left, right] : others === 3 ? [left, top, right] : [left, top, right, you]
  return {
    circle: { x: x - wide / 2, y: y - high / 2, wide, high },
    portal: { x: x - portal / 2, y: y - portal * 0.86, wide: portal, high: portal },
    shown, item, portrait,
    you: at(you),
    others: seats.map(at),
  }
}
/** Whether a player has room beside them for their Rituals. Below them is the circle, or the edge of the screen. */
export const isBeside = (shape: Shape, isYou: boolean, others: number, index: number) => isYou || index === 3 || (shape !== 'upright' && (others === 1 || (others >= 3 && index === 1)))
