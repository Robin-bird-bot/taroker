import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { level } from '../../feel/run'
import { drawStars } from '../../feel/sky'
import { borderOf, loadSky, tableScene } from '../../feel/skies'
import { isMovingBorder, tableBorder } from '../../feel/skies/border'
import { keepDrawing, SLOW_FRAMES } from '../../feel/skies/loop'
import { drawMoon, MOON_ROOM } from '../../feel/skies/moon'
import { skyPicture } from '../../feel/skies/pictures'
import type { Place } from '../../feel/skies/spot'
import { useSettings } from '../../settings'
import type { Screen } from '../../table/screen'
import { skyArt } from '../pieces'
import type { SkyInfo } from '../words'
import { feltPlace, skyPlace } from './columns'

/* What a rare Constellation leaves on the table for the rest of its round: a calmer version of how it arrived. */

const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`
const at = (left: number, top: number, width: number, height: number): CSSProperties => ({ left: u(left), top: u(top), width: u(width), height: u(height) })
/** The picture ends just inside the line of the table. */
const INSIDE = 0.95
const GOLD = { line: '#e8b14a', star: '#ffe9a8' }
/** The moment a scene is held at when nothing may move. */
const STILL_AT = 4

/** Where the moon behind a figure is, in units: its left, its top and its size. It hangs low under Rising, and full behind Ascended. */
function moonPlace(isUp: boolean, width: number, height: number) {
  const size = isUp ? Math.min(height * 1.25, width * 1.12) : Math.min(height * 0.95, width * 0.8)
  return { left: width / 2 - size / 2, top: isUp ? height * (width > height ? 0.2 : 0.42) : height - size * 0.36, size }
}

export function RareSky({ sky, number, screen }: { sky: SkyInfo; number: number | null; screen: Screen }) {
  const { effects, planets } = useSettings()
  const moon = useRef<HTMLCanvasElement>(null)
  const stars = useRef<HTMLCanvasElement>(null)
  const scene = useRef<HTMLCanvasElement>(null)
  const saucer = useRef<HTMLImageElement>(null)
  const { u: unit } = screen
  const felt = feltPlace(screen)
  const [width, height] = [felt.width - 2 * INSIDE, felt.height - 2 * INSIDE]
  const { tier, hue, figure } = sky
  const isUp = tier === 'ascended'
  const full = moonPlace(isUp, width, height)

  useLayoutEffect(() => {
    if (!figure) return
    void drawMoon(moon.current!, hue, { isShaded: !isUp })
    drawStars(stars.current!, sky, 2, isUp ? { line: `hsl(${hue} 90% 78%)`, star: '#ffffff' } : GOLD)
  }, [sky, figure, hue, isUp])

  useEffect(() => {
    const canvas = scene.current
    if (!canvas) return
    const square = Math.max(2, Math.round(unit * 0.3)) / unit
    canvas.width = Math.ceil(width / square)
    canvas.height = Math.ceil(height / square)
    const place: Place = [(full.left + full.size / 2) / square, (full.top + full.size / 2) / square, full.size / 2 / square]
    const draw = tableScene(sky, canvas.width, canvas.height, place)
    if (!draw) return
    const pen = canvas.getContext('2d')!
    const show = (time: number) => {
      const place = draw(pen, time)
      if (place && saucer.current) Object.assign(saucer.current.style, { width: `${place.wide * 100}%`, left: `${(place.left - place.wide / 2) * 100}%`, top: `${place.top * 100}%` })
    }
    if (level()) {
      void loadSky(sky)
      return keepDrawing(SLOW_FRAMES, show)
    }
    let isGone = false
    void loadSky(sky).then(() => !isGone && show(STILL_AT))
    return () => void (isGone = true)
  }, [sky, unit, width, height, full.left, full.top, full.size, effects, planets])

  const { left, top, width: wide, height: high } = skyPlace(screen, sky.box)
  // The moon's canvas has room around it for its light.
  const room = full.size * MOON_ROOM
  return (
    <div className={`rare-sky is-${tier} is-${sky.id}`} style={at(felt.left + INSIDE, felt.top + INSIDE, width, height)} aria-hidden="true">
      {figure && <canvas ref={moon} className="sky-moon" style={at(full.left - room, full.top - room, full.size + room * 2, full.size + room * 2)} />}
      {figure && (
        <div className="sky-figure" style={at(left - felt.left - INSIDE, top - felt.top - INSIDE, wide, high)}>
          <img src={skyArt(figure, '-shadow')} alt="" />
          <img className="sky-outline" src={skyArt(figure, '-figure')} alt="" />
          <canvas ref={stars} />
        </div>
      )}
      {tier !== 'rising' && <canvas ref={scene} className="sky-scene" />}
      {sky.id === 'invasion' && <img ref={saucer} className="sky-saucer" src={skyPicture('ufo')} alt="" />}
      {number !== null && <b className="sky-number">{number}</b>}
    </div>
  )
}

/** How long the border takes to draw itself round the table, in milliseconds. */
const OPENING = 820
/** It is drawn on a canvas a little larger than the table, by this many squares. */
const OVER = 6

/** The border of a rare Constellation, round the table. */
export function TableBorder({ sky, screen }: { sky: SkyInfo; screen: Screen }) {
  const { effects } = useSettings()
  const canvas = useRef<HTMLCanvasElement>(null)
  const began = useRef<number | null>(null)
  const felt = feltPlace(screen)
  const { u: unit } = screen
  const square = Math.max(2, Math.round(unit * 0.42)) / unit
  const [wide, high] = [Math.round(felt.width / square) + OVER, Math.round(felt.height / square) + OVER]

  useEffect(() => {
    const look = borderOf(sky)
    // A window this small has no room for a border.
    if (!look || wide < 60 || high < 40) return
    const element = canvas.current!
    element.width = wide
    element.height = high
    const pen = element.getContext('2d')!
    const draw = tableBorder(look, wide, high)
    if (!level()) return draw(pen, 0, 1)
    /** It waits until the reveal has left the table. */
    const drawn = () => {
      if (began.current === null && document.querySelector('.reveal')) return 0
      began.current ??= performance.now()
      return Math.min(1, (performance.now() - began.current) / OPENING)
    }
    let stop = keepDrawing(30, () => {
      draw(pen, 0, drawn())
      if (drawn() < 1) return
      stop()
      if (isMovingBorder(look.border)) stop = keepDrawing(SLOW_FRAMES, (time) => draw(pen, time, 1))
    })
    return () => stop()
  }, [sky, wide, high, effects])

  return <canvas ref={canvas} className="table-border" style={at(felt.left - (wide * square - felt.width) / 2, felt.top - (high * square - felt.height) / 2, wide * square, high * square)} aria-hidden="true" />
}
