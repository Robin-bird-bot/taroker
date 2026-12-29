import { ANOMALIES } from './anomalies'
import { OLD } from './ascendedOld'
import { ZODIAC } from './ascendedZodiac'
import type { Border, BorderLook } from './border'
import { cloudySky } from './clouds'
import { comet } from './comet'
import { drawHole, makeHole, type Hole } from './hole'
import { drawAuroraStars, drawCurtains } from './lights'
import { loadOrbs } from './orbs'
import type { Pen } from './pen'
import { loadPictures } from './pictures'
import { PLANETS } from './planets'
import { drawBeam, drawGround } from './saucer'
import { placeOf, type Ascended, type Place, type Scene } from './spot'
import './skies.css'

/** What the drawing needs to know about a Constellation. */
export interface SkyLook {
  id: string
  tier: 'basic' | 'rising' | 'ascended' | 'planet' | 'anomaly'
  hue: number
  saturation?: number
  border: number | 'plain'
  figure: string | null
}

/** The Planets and Anomalies that are drawn as one scene, and Cloudy Sky. */
export const SCENES: Record<string, Scene> = { ...PLANETS, ...ANOMALIES, comet, 'cloudy-sky': cloudySky }
/** What moves under each Ascended Constellation, by its figure. */
export const ASCENDED: Record<string, Ascended> = { ...OLD, ...ZODIAC }

/** The rare ones have more than stars, lines and a figure: a table, a card and an arrival of their own. */
export const isRare = ({ tier, id }: SkyLook) => tier !== 'basic' || id in SCENES
export const borderOf = ({ border, hue, saturation = 80 }: SkyLook): BorderLook | null => (border === 'plain' ? null : { border: border as Border, hue, saturation })

/** The ones with a planet or a moon that is drawn from a map. */
const WITH_ORBS = [...Object.keys(PLANETS), 'super-moon', 'micro-moon']
/** Loads what the scene of a Constellation is made of. */
export async function loadSky({ id }: SkyLook) {
  await Promise.all([WITH_ORBS.includes(id) && loadOrbs(), id === 'false-star' && loadPictures(['station']), id === 'invasion' && loadPictures(['ufo'])])
}

/** Where the saucer hangs, in parts of the table, and how wide it is. */
export interface Saucer {
  left: number
  top: number
  wide: number
}
/**
 * The calmer picture that stays on the table for the rest of the round. `moon` is where the moon behind an Ascended figure is.
 * The saucer of the Invasion is a picture, so its place is given back instead.
 */
export function tableScene({ id, tier, figure }: SkyLook, wide: number, high: number, moon?: Place): ((pen: Pen, time: number) => Saucer | void) | null {
  const clear = (pen: Pen) => pen.clearRect(0, 0, wide, high)
  if (tier === 'ascended') {
    const draw = ASCENDED[figure!]
    return (pen, time) => {
      clear(pen)
      draw(pen, wide, high, time, 1, moon)
    }
  }
  if (id === 'black-hole') {
    let hole: Hole | null = null
    return (pen, time) => {
      clear(pen)
      hole ??= makeHole(wide, high, wide / 2, high / 2, Math.max(4, Math.min(high * 0.24, wide * 0.2)))
      drawHole(pen, hole, time, 0.68)
    }
  }
  if (id === 'invasion') {
    return (pen, time) => {
      clear(pen)
      const x = wide * (0.5 + Math.sin(time * 0.45) * 0.34)
      const saucer = Math.min(wide * 0.2, high * 0.62)
      const top = saucer * -0.05 + Math.sin(time * 1.7) * 1.2
      drawGround(pen, wide, high, time)
      drawBeam(pen, x, top + saucer * 0.31, saucer * 0.155, high, saucer * 0.75, time, 0.5)
      return { left: x / wide, top: top / high, wide: saucer / wide }
    }
  }
  if (id === 'aurora') {
    return (pen, time) => {
      clear(pen)
      drawAuroraStars(pen, wide, high, time, 0.8, 60)
      drawCurtains(pen, wide, high * 1.12, time * 0.8, 0.8)
    }
  }
  const scene = SCENES[id]
  if (!scene) return null
  const spot = placeOf(id, wide, high, 'table')
  return (pen, time) => {
    clear(pen)
    scene(pen, wide, high, time + 6, 1, { ...spot, come: 1, since: time + 9 })
  }
}
