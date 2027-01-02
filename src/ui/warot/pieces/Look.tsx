import type { CSSProperties } from 'react'
import { LivePicture } from '../../feel/LivePicture'
import { PixelPicture } from '../../table/PixelPicture'
import { art, maskOf, SUIT_LINES } from './art'
import type { CardLook } from './looks'
import { BURNING, SCENT, SPARKING } from '../fields/films'
import './pieces.css'
import '../../feel/spells.css'
import '../../feel/warItems.css'

const change = (now: number, start: number) => (now > start ? 'more' : now < start ? 'less' : '')
export const Icon = ({ name }: { name: string }) => <i className="shape" style={{ '--m': maskOf(name) } as CSSProperties} />

/** What lies over a card, in the lanes and in the hand: a perk's film, fire, its numbers, a shield, small marks, and a lamb or a bomb. */
export function Look({ look: { film, isGlowing, stats, shield, isHidden, isArmed, isSeen, isTaunting, isLamb, isBomb, wounds, isFrozen, isRaging, isBurning, isScented, isWinded, spiedBy, isSparking } }: { look: CardLook }) {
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
      {wounds > 0 && (
        <span className="stats">
          <b className="less">
            <Icon name="i-def" />−{wounds}
          </b>
        </span>
      )}
      {shield > 0 && (
        <span className="shield">
          <img className="px" src={art('shield')} alt="" draggable={false} />
          <b>{shield}</b>
        </span>
      )}
      {isFrozen && <i className="ice-block" />}
      {isRaging && <i className="rage-edge" />}
      {isScented && <LivePicture kind={SCENT} className="item-aura" />}
      {isBurning && <LivePicture kind={BURNING} className="item-aura" />}
      {isSparking && <LivePicture kind={SPARKING} className="item-aura" />}
      {isScented && (
        <i className="item-scent">
          <img className="px" src={art('items/signs/aroma')} alt="" draggable={false} />
        </i>
      )}
      {isWinded && <i className="wind-film" />}
      {isLamb && <img className="px rider lamb" src={art('lamb')} alt="" draggable={false} />}
      {isBomb && <img className="px rider bomb" src={art('bomb')} alt="" draggable={false} />}
      {isArmed && <img className="px card-mark on-left" src={art('m-mine')} alt="" draggable={false} />}
      {isTaunting && <img className={`px card-mark on-left ${isArmed ? 'below' : ''}`} src={art('m-taunt')} alt="" draggable={false} />}
      {(isHidden || isSeen) && <img className="px card-mark" src={art(isHidden ? 'm-moon' : 'm-eye')} alt="" draggable={false} />}
      {spiedBy && (
        <span className="card-mark spying" style={{ '--m': maskOf('m-eye'), '--sc': SUIT_LINES[spiedBy] } as CSSProperties}>
          <PixelPicture name="eye" />
        </span>
      )}
    </>
  )
}
