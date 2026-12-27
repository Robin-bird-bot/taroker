import type { CSSProperties } from 'react'
import { LivePicture } from '../../feel/LivePicture'
import { art, maskOf, SUIT_LINES } from './art'
import type { CardLook } from './looks'
import './pieces.css'

const change = (now: number, start: number) => (now > start ? 'more' : now < start ? 'less' : '')
export const Icon = ({ name }: { name: string }) => <i className="shape" style={{ '--m': maskOf(name) } as CSSProperties} />

/** What lies over a card, in the lanes and in the hand: a perk's film, fire, its numbers, a shield and small marks. */
export function Look({ look: { film, isGlowing, stats, shield, isHidden, isArmed } }: { look: CardLook }) {
  return (
    <>
      {isGlowing && <LivePicture kind="sun" className="corona" />}
      {isGlowing && <LivePicture kind="tint" className="film glowing" />}
      {film && (
        <span className={`film-frame ${isGlowing ? 'over-glow' : ''}`} style={{ '--sc': SUIT_LINES[film] } as CSSProperties}>
          <LivePicture kind={film} className="film" />
        </span>
      )}
      {stats && (
        <span className="stats">
          <b className={change(stats.attack, stats.start)}>
            <Icon name="i-atk" />
            {stats.attack}
          </b>
          <b className={change(stats.defense, stats.start)}>
            <Icon name="i-def" />
            {stats.defense}
          </b>
        </span>
      )}
      {shield > 0 && (
        <span className="shield">
          <img className="px" src={art('shield')} alt="" draggable={false} />
          <b>{shield}</b>
        </span>
      )}
      {isArmed && <img className="px card-mark armed" src={art('m-mine')} alt="" draggable={false} />}
      {isHidden && <img className="px card-mark" src={art('m-moon')} alt="" draggable={false} />}
    </>
  )
}
