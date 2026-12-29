import type { Screen, Shape } from '../../table/screen'
import type { Box } from './altarPlaces'

/* The five banners at the start of a game, in units. A banner is a picture of 96 by 180 pixels, with two names below it. */

interface Sizes {
  wide: number
  gap: number
  /** Below a banner, for its names. */
  names: number
  perRow: number
  begin: { wide: number; high: number }
  /** At the bottom, for the menu button. */
  menu: number
}
const SIZES: Record<Shape, Sizes> = {
  computer: { wide: 21, gap: 4, names: 10, perRow: 5, begin: { wide: 22, high: 6.4 }, menu: 0 },
  sideways: { wide: 14.4, gap: 3.4, names: 7.6, perRow: 5, begin: { wide: 18, high: 5.9 }, menu: 0 },
  upright: { wide: 14.6, gap: 2.2, names: 8, perRow: 3, begin: { wide: 18, high: 6.2 }, menu: 7.4 },
}
/** A lit banner hangs this much lower. */
export const LOWER = 1.2

export interface BannerLayout {
  /** Without the names. */
  banners: Box[]
  begin: Box
}
export function bannerLayout({ shape, width, height }: Pick<Screen, 'shape' | 'width' | 'height'>, count: number): BannerLayout {
  const { wide, gap, names, perRow, begin, menu } = SIZES[shape]
  const high = (wide * 180) / 96
  const rows = Math.ceil(count / perRow)
  const top = Math.max(0.6, (height - menu - rows * (high + names) - begin.high) / 2)
  const banners = Array.from({ length: count }, (_, i): Box => {
    const row = Math.floor(i / perRow)
    const inRow = Math.min(perRow, count - row * perRow)
    const left = (width - inRow * wide - (inRow - 1) * gap) / 2
    return { x: left + (i % perRow) * (wide + gap), y: top + row * (high + names), wide, high }
  })
  return { banners, begin: { x: (width - begin.wide) / 2, y: top + rows * (high + names), ...begin } }
}
