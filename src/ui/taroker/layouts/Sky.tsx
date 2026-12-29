import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { drawGlow, drawStars, drawTwinkles } from '../../feel/sky'
import { isRare } from '../../feel/skies'
import { useSettings } from '../../settings'
import type { Screen } from '../../table/screen'
import { skyArt } from '../pieces'
import { isThin, type SkyInfo } from '../words'
import { skyPlace } from './columns'
import { RareSky } from './RareSky'

const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`
/** The stars and lines on the table are in the table's own blue. */
const INK = { line: '#3a4c86', star: '#5f74b8' }

/** The Constellation set into the table: its figure as a shadow with a faint outline, and its stars and lines. */
function BasicSky({ sky, screen }: { sky: SkyInfo; screen: Screen }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => drawStars(canvas.current!, sky, 2, INK), [sky])
  const { left, top, width, height } = skyPlace(screen, sky.box)
  return (
    <div className="table-sky" style={{ left: u(left), top: u(top), width: u(width), height: u(height) } as CSSProperties} aria-hidden="true">
      {sky.figure && <img src={skyArt(sky.figure, '-shadow')} alt="" />}
      {sky.figure && <img className={`figure ${isThin(sky) ? 'thin' : ''}`} src={skyArt(sky.figure, '-figure')} alt="" />}
      <canvas ref={canvas} />
    </div>
  )
}

/** What the Constellation of this round shows on the table. `number` is what Uranus rolled. */
export const TableSky = ({ sky, number, screen }: { sky: SkyInfo; number: number | null; screen: Screen }) =>
  isRare(sky) ? <RareSky sky={sky} number={number} screen={screen} /> : <BasicSky sky={sky} screen={screen} />

/** How often the stars behind the table change, in milliseconds. Slow on purpose: it is a quiet background. */
const TWINKLE = 170

/** Whether anything may move by itself in the background. */
const holdsStill = (effects: string) => effects === 'off' || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Only the stars, over the whole screen. */
export function Stars({ hue, screen }: { hue: number; screen: Screen }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { effects } = useSettings()
  const { u: unit, width, height } = screen
  useEffect(() => {
    const element = canvas.current!
    const size = Math.max(2, Math.round(unit * 0.24))
    element.width = Math.ceil(window.innerWidth / size)
    element.height = Math.ceil(window.innerHeight / size)
    const still = holdsStill(effects)
    drawTwinkles(element, null, hue, still ? null : performance.now())
    if (still) return
    const timer = setInterval(() => !document.hidden && drawTwinkles(element, null, hue, performance.now()), TWINKLE)
    return () => clearInterval(timer)
  }, [hue, unit, width, height, effects])
  return <canvas ref={canvas} aria-hidden="true" />
}

/** The dark around the table: soft clouds in the Constellation's colour, brightest near the table, and small stars. */
export function SkyBehind({ sky, screen }: { sky: SkyInfo | null; screen: Screen }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { effects } = useSettings()
  const { u: unit, shape, height } = screen
  useEffect(() => {
    const element = canvas.current!
    const table = element.parentElement?.querySelector('.table-top')
    if (!table) return
    const room = element.getBoundingClientRect()
    const at = table.getBoundingClientRect()
    const size = Math.max(2, Math.round(unit * 0.24))
    element.width = Math.ceil(room.width / size)
    element.height = Math.ceil(room.height / size)
    const edge = { left: (at.left - room.left) / size, top: (at.top - room.top) / size, right: (at.right - room.left) / size, bottom: (at.bottom - room.top) / size }
    const glow = sky && drawGlow(element.width, element.height, sky, edge)
    const still = holdsStill(effects)
    drawTwinkles(element, glow, sky?.hue ?? 230, still ? null : performance.now())
    if (still) return
    const timer = setInterval(() => !document.hidden && drawTwinkles(element, glow, sky?.hue ?? 230, performance.now()), TWINKLE)
    return () => clearInterval(timer)
  }, [sky, unit, shape, height, effects])
  return <canvas ref={canvas} className="sky-behind" aria-hidden="true" />
}
