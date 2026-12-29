import { clamp, type Drawing, type Pen } from './pen'

/** Where a Planet or an Anomaly is being drawn: over the whole screen, set into the table, or on its card. */
export type Where = 'reveal' | 'table' | 'card'
export interface Spot {
  where: Where
  /** Its middle and its radius, in squares of the canvas. */
  cx: number
  cy: number
  R: number
  /** How far it has come on its way in, from 0 to 1. */
  come: number
  /** Seconds since it arrived. Below 0: not yet. */
  since: number
}
export type Scene = (pen: Pen, wide: number, high: number, time: number, strength: number, spot: Spot) => void
/** What moves under an Ascended Constellation. Some of it goes round the moon behind the figure: its middle and radius. */
export type Ascended = (pen: Pen, wide: number, high: number, time: number, strength: number, moon?: Place) => void
export type { Drawing }

export type Place = [cx: number, cy: number, radius: number]
const ON_CARD: Record<string, number> = { 'super-moon': 50, 'false-star': 42, comet: 40, supernova: 28, saturn: 31, eclipse: 36, jupiter: 50, uranus: 38, neptune: 40, 'cloudy-sky': 38 }
/** These have arms or rings around them, so they are drawn a little smaller. */
const REACHES_OUT = ['saturn', 'supernova']
/** The ones that hang somewhere else over the table than in its middle. */
const ON_TABLE: Record<string, (wide: number, high: number) => Place> = {
  jupiter: (wide, high) => (wide > high ? [wide * 0.5, high * 1.22, high * 0.98] : [wide * 0.5, high * 0.98, wide * 0.62]),
  'super-moon': (wide, high) => [wide * 0.5, high * 0.56, Math.min(high * 0.5, wide * 0.44)],
  'micro-moon': (wide, high) => [wide * 0.5, high * 0.56, Math.min(high * 0.4, wide * 0.36)],
  'false-star': (wide, high) => [wide * 0.5, high * 0.58, Math.min(high * 0.3, wide * 0.24)],
}

/** Where something hangs on a canvas of this size. */
export function placeOf(id: string, wide: number, high: number, where: Where): Omit<Spot, 'come' | 'since'> {
  const isUpright = high > wide
  const k = REACHES_OUT.includes(id) ? (where === 'reveal' ? 0.78 : 0.8) : 1
  let place: Place
  if (where === 'card') place = [68, id === 'comet' ? 74 : 84, ON_CARD[id] ?? 43]
  else if (where === 'table') place = ON_TABLE[id]?.(wide, high) ?? [wide * 0.5, high * 0.57, Math.min(high * 0.34, wide * 0.32) * k]
  else if (id === 'super-moon') place = [wide / 2, high * (isUpright ? 0.38 : 0.42), Math.min(wide * (isUpright ? 0.44 : 0.3), high * (isUpright ? 0.25 : 0.36))]
  else place = [wide / 2, high * (isUpright ? 0.36 : 0.4), Math.min(wide * (isUpright ? 0.34 : 0.2), high * (isUpright ? 0.2 : 0.28)) * k]
  const [cx, cy, R] = place
  return { where, cx, cy, R: Math.round(clamp(R, 1, 4000)) }
}
