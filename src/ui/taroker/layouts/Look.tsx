import { useEffect, useEffectEvent, useRef } from 'react'
import type { Screen, Shape } from '../../table/screen'
import type { RitualInPlay } from '../rituals'
import { RitualList } from './Rituals'

export interface Looking {
  held: RitualInPlay
  /** Opened by a tap or click, so it stays until the next one. */
  isTap: boolean
  /** Where the square card is, in u: its middle, its top edge and its bottom edge. */
  x: number
  above: number
  below: number
}

const WIDE: Record<Shape, number> = { computer: 40, sideways: 38, upright: 46 }
const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`

/** The full card of a Ritual in play, beside its square: below one at the top of the screen, above one at the bottom. */
export function Look({ held, isTap, x, above, below, screen, onClose }: Looking & { screen: Screen; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const wide = WIDE[screen.shape]
  const close = useEffectEvent(onClose)
  useEffect(() => {
    if (!isTap) return
    const onDown = (event: PointerEvent) => {
      const { target } = event
      if (target instanceof Element && !target.closest('.look, .ritual-square')) close()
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
      <RitualList rituals={held.parts} />
    </div>
  )
}
