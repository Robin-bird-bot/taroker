import type { CSSProperties } from 'react'
import { Dyed } from '../../feel/dyes/Dyed'
import { asset } from '../../assets'
import { Portrait } from '../../table/Portrait'
import type { Screen } from '../../table/screen'
import { useSettings } from '../../settings'
import { lookedAt, type OnLook } from '../looking'
import type { CircleData } from '../tableData'
import type { Box } from './altarPlaces'
import { circleLayout, isBeside } from './circlePlaces'
import { ritualArt, RitualItem } from './Rituals'
import { Stars } from './Sky'
import './circle.css'

const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`
const boxStyle = ({ x, y, wide, high }: Box): CSSProperties => ({ left: u(x), top: u(y), width: u(wide), height: u(high) })
/** The stars behind it are violet, whatever this round's Constellation is. */
const VIOLET = 262

/** Everyone sits round the circle while the last players choose. Whoever is ready lights up. Then it shows what each of them picked. */
export function Circle({ circle, screen, onLook }: { circle: CircleData; screen: Screen; onLook: OnLook }) {
  const isStill = useSettings().effects === 'off'
  const others = circle.seats.filter(({ isYou }) => !isYou)
  const layout = circleLayout(screen, others.length)
  return (
    <div className={`circle ${isStill ? 'still' : ''} ${circle.isShowing ? 'showing' : ''}`} role="group" aria-label={circle.label}>
      <Stars hue={VIOLET} screen={screen} />
      <i className="circle-ring" style={{ ...boxStyle(layout.circle), backgroundImage: `url("${ritualArt('circle')}")` }} />
      <i className="circle-portal" style={{ ...boxStyle(layout.portal), backgroundImage: `url("${ritualArt('orb')}")` }} />
      <ul>
        {circle.seats.map(({ seat, name, color, person, isYou, isReady, isPicker, rituals }) => {
          const index = others.findIndex((other) => other.seat === seat)
          const [x, y] = isYou ? layout.you : layout.others[index]
          return (
            <li
              key={seat}
              data-at={seat}
              className={`${isReady ? 'ready' : ''} ${isPicker ? 'picker' : ''} ${isBeside(screen.shape, isYou, others.length, index) ? 'beside' : ''}`}
              style={{ '--c': color, '--item': u(layout.item), '--size': u(layout.portrait), left: u(x), top: u(y) } as CSSProperties}
            >
              <span className="circle-player">
                <Portrait person={person} />
                <b>
                  <Dyed of={person}>{name}</Dyed>
                </b>
                <i className="circle-dots" role="img" aria-label={isReady ? 'Ready' : 'Still choosing'}>
                  <u />
                  <u />
                  <u />
                </i>
              </span>
              <span className="circle-rituals">
                {rituals.map((held) => (
                  <button key={held.id} className="circle-ritual" data-item={held.ritual.id} aria-label={held.parts.map((part) => `${part.name}: ${part.text}`).join(' ')} {...lookedAt({ held }, onLook)}>
                    <RitualItem ritual={held.ritual}>{held.small && <img className="ritual-small" src={asset(`art/${held.small.art}`)} alt="" />}</RitualItem>
                  </button>
                ))}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
