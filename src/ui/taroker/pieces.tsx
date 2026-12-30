import { useEffect, useRef } from 'react'
import { asset } from '../assets'
import { level } from '../feel/run'
import { isRare, loadSky } from '../feel/skies'
import { CARD_HIGH, CARD_WIDE, livingCard } from '../feel/skies/card'
import { keepDrawing, SLOW_FRAMES } from '../feel/skies/loop'
import { useSettings } from '../settings'
import { Stars } from '../table/Star'
import { lookedAt, type OnLook } from './looking'
import { listed, type SkyInfo } from './words'

/** A star for each round needed, which fills in once it is won. Pointing or tapping shows the Constellations of those rounds. */
export function Wins({ name, wins, goal, won, onLook }: { name: string; wins: number; goal: number; won: SkyInfo[]; onLook: OnLook }) {
  return (
    <button className="wins" aria-label={`${name}: ${wins} of ${goal} rounds won${won.length > 0 ? `, under ${listed(won.map((sky) => sky.name))}` : ''}`} {...lookedAt({ won }, onLook)}>
      <Stars won={wins} goal={goal} />
    </button>
  )
}

/** A Constellation's picture: `` for the whole sky, `-figure` the outline, `-shadow`, or `-card`. */
export const skyArt = (id: string, part: '' | '-figure' | '-shadow' | '-card' | '-base' = '') => asset(`art/constellations/pixel/${id}${part}.png`)

/** A picture of a theme or its Burden: `figure-`, `icon-`, `card-` or `face-` and its name. */
export const burdenArt = (name: string) => asset(`art/burdens/${name}.png`)

/** Alagard has no ö, so its two dots are drawn on. */
export function SkyName({ name }: { name: string }) {
  const [start, end] = name.split('ö')
  if (end === undefined) return name
  return (
    <span aria-label={name} role="text">
      {start}
      <i className="umlaut">o</i>
      {end}
    </span>
  )
}

/** Over a card from Ascended up: something on it moves, and light runs round its border. Without effects it lies still. */
function Living({ sky }: { sky: SkyInfo }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { effects } = useSettings()
  useEffect(() => {
    const draw = livingCard(sky)
    if (!draw || !level()) return
    const pen = canvas.current!.getContext('2d')!
    void loadSky(sky)
    const stop = keepDrawing(SLOW_FRAMES, (time) => draw(pen, time))
    return () => {
      stop()
      pen.clearRect(0, 0, CARD_WIDE, CARD_HIGH)
    }
  }, [sky, effects])
  return <canvas ref={canvas} width={CARD_WIDE} height={CARD_HIGH} aria-hidden="true" />
}

/** Longer texts are written smaller, so that they fit the card. */
const sizeOf = (text: string) => (text.length > 90 ? 'longest' : text.length > 62 ? 'long' : '')
/** The card of a Constellation, with what it does. With `isStill` nothing on it moves. */
export const SkyCard = ({ sky, isStill = false }: { sky: SkyInfo; isStill?: boolean }) => (
  <div className="sky-card">
    <img src={skyArt(sky.id, '-card')} alt={sky.name} />
    {isRare(sky) && !isStill && <Living sky={sky} />}
    <p className={sizeOf(sky.short)}>{sky.short}</p>
  </div>
)

const MOST_PIPS = 5

/**
 * Small symbols for how many turns of a kind are left: a card for each hand, a cross for each discard turn.
 * Cards can change those numbers. Past five there is one symbol and a number.
 */
export function Pips({ left, of, shape, label }: { left: number; of: number; shape: 'cards' | 'crosses'; label: string }) {
  const count = Math.max(left, of)
  const isMany = count > MOST_PIPS
  return (
    <span className={`pips ${shape}`} role="img" aria-label={`${left} ${label} left`}>
      {Array.from({ length: isMany ? 1 : count }, (_, i) => (
        <i key={i} className={i < left ? 'on' : ''} />
      ))}
      {isMany && <b>{left}</b>}
    </span>
  )
}
