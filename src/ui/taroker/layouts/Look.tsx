import { useEffect, useEffectEvent, useRef } from 'react'
import type { Screen, Shape } from '../../table/screen'
import type { LookedAt } from '../looking'
import { SkyCard } from '../pieces'
import { RitualList } from './Rituals'

export interface Looking {
  /** Which button it belongs to. */
  id: string
  at: LookedAt
  /** Opened by a tap or click, so it stays until the next one. */
  isTap: boolean
  /** Where the button is, in u: its middle, its top edge and its bottom edge. */
  x: number
  above: number
  below: number
}

const WIDE: Record<Shape, number> = { computer: 40, sideways: 38, upright: 46 }
/** A Constellation's card, and the window with only a few words in it. */
const SKY: Record<Shape, number> = { computer: 13, sideways: 10.5, upright: 13 }
const NONE: Record<Shape, number> = { computer: 28, sideways: 28, upright: 26 }
const GAP = 1.4
const EDGE = 2.4
const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`

/** The full card of a Ritual in play, or the Constellations somebody won under, beside its button: below one at the top of the screen, above one at the bottom. */
export function Look({ at, isTap, x, above, below, screen, onClose }: Looking & { screen: Screen; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const { shape } = screen
  const won = 'won' in at ? at.won.length : 0
  const wide = 'held' in at ? WIDE[shape] : won ? won * SKY[shape] + (won - 1) * GAP + EDGE : NONE[shape]
  const close = useEffectEvent(onClose)
  useEffect(() => {
    if (!isTap) return
    const onDown = (event: PointerEvent) => {
      const { target } = event
      if (target instanceof Element && !target.closest('.look, .ritual-square, .circle-ritual, .wins')) close()
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [isTap])
  const isAtTop = above < screen.height / 2
  return (
    <div
      ref={box}
      className="box look"
      role="status"
      style={{
        width: u(wide),
        left: u(Math.max(0.6, Math.min(screen.width - wide - 0.6, x - wide / 2))),
        ...(isAtTop ? { top: u(below + 1) } : { bottom: u(screen.height - above + 1) }),
      }}
    >
      {'held' in at ? (
        <RitualList rituals={at.held.parts} />
      ) : won ? (
        <div className="look-won" style={{ gap: u(GAP) }}>
          {at.won.map((sky, i) => (
            <SkyCard key={i} sky={sky} />
          ))}
        </div>
      ) : (
        <p>No Constellations won yet</p>
      )}
    </div>
  )
}
