import { useEffect, useEffectEvent, useRef, type CSSProperties } from 'react'
import { sound } from '../../feel/sound'
import type { Screen } from '../../table/screen'
import { colorsOf, paintAir, paintGround, type Area, type Charged, type Span } from '../fields/paint'
import type { GroundInfo } from '../itemData'
import type { TableLane } from '../tableData'
import type { Places } from './places'

/* The Battlefield on the table: its ground under the cards, and its weather in front of them. Nothing of it can be clicked but its name. */

/** How large its squares are, in u, and the smallest they get, in pixels. */
const [GROUND, AIR, LEAST] = [0.3, 0.24, 2]
/** How high the grass along the lower edge grows, in u. */
const GRASS = 5.6

interface GroundProps {
  ground: GroundInfo
  lanes: TableLane[]
  places: Places
  screen: Screen
  /** Something covers the table, so it stands still. */
  isPaused: boolean
}

export function Ground({ ground: { id, part }, lanes, places, screen: { u }, isPaused }: GroundProps) {
  const under = useRef<HTMLCanvasElement>(null)
  const over = useRef<HTMLCanvasElement>(null)
  const { left, top, width, height, split } = places.ground
  const [from, tall] = part === 'all' ? [0, 1] : part === 'top' ? [0, split] : [split, 1 - split]
  const size = { width: width * u, height: height * u, part, split }

  /** Every card on it, from its top left corner, in pixels. */
  const cards = useEffectEvent((): (Charged & { isCharged: boolean })[] =>
    lanes.flatMap(({ side, lane, card }) => {
      if (!card || typeof lane !== 'number' || (part !== 'all' && (side === 'you') !== (part === 'low'))) return []
      const box = places.lane(side, lane)
      return [{ left: (box.left - left) * u, top: (box.top - top - from * height) * u, width: box.width * u, height: (box.height ?? 0) * u, isCharged: card.look.isCharged }]
    }),
  )
  const charged = useEffectEvent(() => cards().filter((card) => card.isCharged))
  /** Grass never grows over the numbers of a card. */
  const inGrass = useEffectEvent((): Span[] => cards().filter((card) => card.top + card.height > (tall * height - GRASS) * u).map((card) => [card.left, card.left + card.width]))
  const rumble = useEffectEvent(() => sound.farThunder(0.22 + Math.random() * 0.25))

  const key = JSON.stringify(size)
  useEffect(() => {
    if (isPaused || !under.current || !over.current) return
    const area = (share: number): Area => ({ ...(JSON.parse(key) as typeof size), pixel: Math.max(LEAST, Math.round(u * share)) })
    const stops = [
      paintGround(under.current, id, area(GROUND), () => rumble()),
      paintAir(over.current, id, area(AIR), { cards: () => inGrass(), charged: () => charged() }),
    ]
    return () => stops.forEach((stop) => stop())
  }, [id, key, u, isPaused])

  const box = (from: number, share: number): CSSProperties => ({ left: left * u, width: width * u, top: (top + from * height) * u, height: share * height * u })
  // The ground reaches a little over the middle, where its edge is torn.
  const pixel = Math.max(LEAST, Math.round(u * GROUND))
  const rows = Math.max(2, Math.floor((height * u) / pixel))
  const torn = 3 / rows
  const half = Math.round(rows * split) / rows
  const share = part === 'all' ? box(0, 1) : part === 'top' ? box(0, half + torn) : box(half - torn, 1 - half + torn)
  return (
    <>
      <canvas key={`${id} ${part}`} ref={under} className="px field-ground" data-field={id} style={share} aria-hidden="true" />
      <canvas ref={over} className="px field-air" style={box(from, tall)} aria-hidden="true" />
    </>
  )
}

/** Its name at the edge of the table. */
export function GroundName({ ground: { id, title, part }, places, onRead }: { ground: GroundInfo; places: Places; onRead: () => void }) {
  const { left, top } = places.groundName(part)
  const { line, name, dark } = colorsOf(id)
  return (
    <button className="field-name" data-item="ground" style={{ left: `calc(${left} * var(--u))`, top: `calc(${top} * var(--u))`, '--line': line, '--name': name, '--dark': dark } as CSSProperties} onClick={onRead}>
      {title}
    </button>
  )
}
