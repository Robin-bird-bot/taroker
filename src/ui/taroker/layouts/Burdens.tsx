import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { MARKS } from '../../feel/particles'
import { Sitter } from '../../table/Portrait'
import { FACE, type BurdenInfo, type BurdenLine, type CardLook } from '../burdens'
import { lookedAt, type OnLook } from '../looking'
import type { TablePlayer } from '../tableData'
import type { Screen, Shape } from '../../table/screen'
import { burdenArt } from '../pieces'
import { listed, themeCard } from '../words'

/* What Burdens look like on the table: over a card, on a player, and in the window that explains them. */

const picture = (name: string): CSSProperties => ({ backgroundImage: `url(${burdenArt(name)})` })

/** The moving layers over a card, and one small number for all that Burdens add or take. */
export function OnCard({ look }: { look: CardLook | undefined }) {
  if (!look) return null
  return (
    <>
      {look.layers.map((layer) => (
        <i key={layer} className={`on-card burden-${layer}${look.isDocile && layer === 'corrupted' ? ' is-docile' : ''}`} style={picture(`card-${layer}`)} />
      ))}
      {look.chip && <b className={`chip burden-chip ${look.isGain ? 'gain' : 'loss'}`}>{look.chip}</b>}
    </>
  )
}

/** A suit's mark in big pixels. */
export const SuitMark = ({ suit }: { suit: NonNullable<BurdenInfo['suit']> }) => (
  <svg className={`suit-mark ${suit}`} viewBox="0 0 5 5" shapeRendering="crispEdges" aria-hidden="true">
    {MARKS[suit].flatMap((row, y) => [...row].flatMap((pixel, x) => (pixel === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width="1.03" height="1.03" fill="currentColor" /> : [])))}
  </svg>
)

/** How high the characters at the table are, in u. They end where the table begins. */
const TALL: Record<Shape, number> = { computer: 16.76, sideways: 9.95, upright: 11.2 }

/** How long each Burden around a portrait shows before the next one, in milliseconds. */
const TURN = 2600

/** A player's picture with what burdens them. Pointing at it, or tapping it, says what that does. */
export function Picture({ player: { name, person, burdens, trouble }, place, screen, onLook, children }: { player: TablePlayer; place: number; screen: Screen; onLook: OnLook; children?: ReactNode }) {
  const [turn, setTurn] = useState(0)
  const count = burdens.length
  useEffect(() => {
    if (count < 2) return
    const timer = window.setInterval(() => setTurn((now) => now + 1), TURN)
    return () => window.clearInterval(timer)
  }, [count])
  const said = listed(burdens.map(({ name: burden, stacks }) => (stacks > 1 ? `${burden} x${stacks}` : burden)))
  return (
    <span className="picture">
      <Sitter person={person} tall={TALL[screen.shape]} u={screen.u} place={place}>
        {count > 0 && burdens.map(({ id }, i) => <i key={id} className={`on-face burden-${id} ${i === turn % count ? 'on' : ''}`} style={picture(FACE[id])} />)}
      </Sitter>
      {children}
      {count > 0 && (
        <>
          <span className="badges" aria-hidden="true">
            {burdens.map(({ id, stacks, suit }) => (
              <span key={id} data-burden={id} style={{ '--sc': themeCard(id).color } as CSSProperties}>
                <img src={burdenArt(`icon-${id}`)} alt="" />
                {stacks > 1 && <b>{stacks}</b>}
                {suit && <SuitMark suit={suit} />}
              </span>
            ))}
          </span>
          <button className="picture-button" aria-label={`${name}: ${said}`} {...lookedAt({ why: trouble }, onLook)} />
        </>
      )}
    </span>
  )
}

/** What is wrong with a card or a player, one Burden after another. */
export const BurdenLines = ({ why }: { why: BurdenLine[] }) => (
  <ul className="burden-lines">
    {why.map(({ id, name, amount, text }, i) => (
      <li key={i} style={{ '--c': themeCard(id).color } as CSSProperties}>
        <img className="burden-icon" src={burdenArt(`icon-${id}`)} alt="" />
        <div>
          <b>{name}</b>
          {amount && <i>{amount}</i>}
          <p>{text}</p>
        </div>
      </li>
    ))}
  </ul>
)
