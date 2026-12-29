import { useEffect, useEffectEvent, useRef, type CSSProperties } from 'react'
import { isRare } from '../../feel/skies'
import type { Screen, Shape } from '../../table/screen'
import type { LookedAt } from '../looking'
import { burdenArt, SkyCard } from '../pieces'
import { BurdenLines } from './Burdens'
import { RitualList } from './Rituals'

export interface Looking {
  /** Which button it belongs to. */
  id: string
  at: LookedAt
  /** Opened by a tap or click, so it stays until the next one. */
  isTap: boolean
  /** Where the button is, in u: its middle, its left and right edge, its top edge and its bottom edge. */
  x: number
  left: number
  right: number
  above: number
  below: number
}

const WIDE: Record<Shape, number> = { computer: 40, sideways: 38, upright: 46 }
/** A Constellation's card, and the window with only a few words in it. */
const SKY: Record<Shape, number> = { computer: 13, sideways: 10.5, upright: 13 }
const NONE: Record<Shape, number> = { computer: 28, sideways: 28, upright: 26 }
const THEME: Record<Shape, number> = { computer: 35, sideways: 43, upright: 38 }
const BURDENS: Record<Shape, number> = { computer: 38, sideways: 46, upright: 44 }
/** A phone held sideways has no room for more than this below each other. Then they lie in two columns. */
const IN_A_COLUMN = 3
const TWO_COLUMNS = 92
const GAP = 1.4
const EDGE = 2.4
const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`

/**
 * The full card of a Ritual in play, the Constellations somebody won under, what a theme is about, or what is wrong with a card. It lies below a
 * button at the top of the screen and above one at the bottom. A banner is tall, so it goes beside that if there is room.
 */
export function Look({ at, isTap, x, left, right, above, below, screen, onClose }: Looking & { screen: Screen; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const { shape } = screen
  const won = 'won' in at ? at.won.length : 0
  const skies = (count: number) => count * SKY[shape] + (count - 1) * GAP + EDGE
  // Someone who won a tiebreak has four. An upright phone has no room for that beside each other.
  const across = skies(won) > screen.width - 1.2 ? Math.ceil(won / 2) : won
  const isTwo = 'why' in at && shape === 'sideways' && at.why.length > IN_A_COLUMN
  const wide = 'theme' in at ? THEME[shape] : isTwo ? TWO_COLUMNS : 'why' in at ? BURDENS[shape] : 'held' in at ? WIDE[shape] : won ? skies(across) : NONE[shape]
  const close = useEffectEvent(onClose)
  useEffect(() => {
    if (!isTap) return
    const onDown = (event: PointerEvent) => {
      const { target } = event
      if (target instanceof Element && !target.closest('.look, .ritual-square, .circle-ritual, .wins, .banner, .picture-button')) close()
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [isTap])
  const isAtTop = ('theme' in at ? (above + below) / 2 : above) < screen.height / 2
  const beside = !('theme' in at) || shape === 'upright' ? null : right + GAP + wide < screen.width - 1 ? right + GAP : left - GAP - wide > 1 ? left - GAP - wide : null
  return (
    <div
      ref={box}
      className={`box look${isTwo ? ' two' : ''}${isTap ? '' : ' hovering'}`}
      role="status"
      style={{
        width: u(wide),
        left: u(beside ?? Math.max(0.6, Math.min(screen.width - wide - 0.6, x - wide / 2))),
        ...(beside !== null ? { top: u((above + below) / 2), translate: '0 -50%' } : isAtTop ? { top: u(below + 1) } : { bottom: u(screen.height - above + 1) }),
      }}
    >
      {'theme' in at ? (
        <div className="about-theme" style={{ '--c': at.theme.color } as CSSProperties}>
          <div>
            <b>{at.theme.name}</b>
            <p>{at.theme.about}</p>
          </div>
          <div className="burden-line">
            <img className="burden-icon" src={burdenArt(`icon-${at.theme.id}`)} alt="" />
            <div>
              <b>{at.theme.burden}</b>
              <p>{at.theme.does}</p>
            </div>
          </div>
        </div>
      ) : 'why' in at ? (
        <BurdenLines why={at.why} />
      ) : 'held' in at ? (
        <RitualList rituals={at.held.parts} />
      ) : won ? (
        <div className={`look-won ${at.won.some(isRare) ? 'told-below' : ''}`} style={{ gap: u(GAP), gridTemplateColumns: `repeat(${across}, 1fr)` }}>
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
