import type { CSSProperties, ReactNode } from 'react'
import type { RitualText } from '../../../data'
import { asset } from '../../assets'
import { useSettings } from '../../settings'
import { MARKS, SUIT_COLORS } from '../../feel/particles'
import { lookedAt, type OnLook } from '../looking'
import type { RitualInPlay } from '../rituals'
import '../../feel/rituals.css'
import './rituals.css'

/* How a Ritual is shown: only the item, with a glow behind it, while you choose. In play, a square card. */

export const ritualArt = (name: string | number) => asset(`art/rituals/${name}.png`)
const picture = (path: string) => `url("${asset(`art/${path}`)}")`
const SQUARES = { potion: 'potion', tome: 'tome', relic: 'relic', bounty: 'bounty', sigil: 'sigil', specialty: 'spec' } as const

/** What is behind it on the square card, which goes by its kind. */
export const squareArt = (type: RitualText['type']) => `url("${ritualArt(`sq-${SQUARES[type]}`)}")`

/** The item itself. As large as the box it is in, or standing on the floor of it. Smoke rises from a Sigil. */
export function RitualItem({ ritual, glows = false, stands = false, children }: { ritual: RitualText; glows?: boolean; stands?: boolean; children?: ReactNode }) {
  const isStill = useSettings().effects === 'off'
  const { type, color, art, smoke } = ritual
  const style = { '--glow': color, '--rays': picture('rituals/glow.png'), ...(smoke && { '--smoke': picture(smoke) }), ...(stands && { '--foot': `${ritual.foot}%` }) } as CSSProperties
  return (
    <span className={`ritual-item ${type} ${isStill ? 'still' : ''}`} style={style}>
      {glows && <i className="ritual-glow" />}
      <img src={asset(`art/${art}`)} alt="" draggable={false} />
      {smoke && <i className="ritual-smoke" />}
      {children}
    </span>
  )
}

/** The small mark of a suit, five pixels wide. */
const SuitMark = ({ suit }: { suit: keyof typeof SUIT_COLORS }) => (
  <svg className="suit-mark" viewBox="0 0 5 5" fill={SUIT_COLORS[suit]} shapeRendering="crispEdges" aria-hidden="true">
    {MARKS[suit].flatMap((row, y) => [...row].map((pixel, x) => pixel === '#' && <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />))}
  </svg>
)

/** In play: a square card in the colour of its kind. What belongs to it is small in its corner. */
export function RitualSquare({ held, onLook }: { held: RitualInPlay; onLook: OnLook }) {
  const { id, ritual, small, ranks, suits, parts } = held
  const name = parts.map((part) => `${part.name}: ${part.text}`).join(' ')
  const picked = [...ranks, ...suits].join(', ')
  return (
    <button
      className="ritual-square"
      data-ritual={id}
      aria-label={`${name}${picked && ` ${picked}`}`}
      style={{ backgroundImage: squareArt(ritual.type) }}
      {...lookedAt({ held }, onLook)}
    >
      <RitualItem ritual={ritual} />
      {small && <img className="ritual-small" src={asset(`art/${small.art}`)} alt="" />}
      {picked && (
        <b className={`ritual-tag ${ranks.length === 1 ? 'one' : ''}`}>
          {ranks.join(' ')}
          {suits.map((suit) => (
            <SuitMark key={suit} suit={suit} />
          ))}
        </b>
      )}
    </button>
  )
}

/** Rituals with their names and what they do. With `onPick`, a click takes one, or crosses out as many as you like. */
export function RitualList({ rituals, onPick, crossed }: { rituals: RitualText[]; onPick?: (id: number) => void; crossed?: number[] }) {
  return (
    <ul className="ritual-list">
      {rituals.map((ritual) => {
        const inside = (
          <>
            <RitualItem ritual={ritual} glows />
            <span>
              <b>{ritual.name}</b>
              {ritual.text}
            </span>
          </>
        )
        return (
          <li key={ritual.id} className={ritual.type}>
            {onPick ? (
              <button className="ritual-row" data-choice={ritual.id} aria-pressed={crossed?.includes(ritual.id)} onClick={() => onPick(ritual.id)}>
                {inside}
              </button>
            ) : (
              <div className="ritual-row">{inside}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
