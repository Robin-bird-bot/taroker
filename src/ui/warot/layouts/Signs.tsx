import type { CSSProperties } from 'react'
import { LivePicture } from '../../feel/LivePicture'
import { bannerFilm } from '../fields/films'
import type { ItemInfo } from '../itemData'
import { art } from '../pieces/art'
import type { Side, TableData, TablePlayer } from '../tableData'
import type { Box, Places } from './places'

/* Plans and orbs at work, and banners. Pointing at one tells what it does. */

const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`
const at = ({ left, top, width, height = 0 }: Box): CSSProperties => ({ left: u(left), top: u(top), width: u(width), height: u(height) })

/** What lies at the table under this name, as in `data-item`. */
export function itemAt({ players, ground }: TableData, key: string): ItemInfo | null {
  const [side, kind, place] = key.split('-')
  if (side === 'ground') return ground
  const player = players[side as Side]
  return (kind === 'plan' ? player?.plans : player?.banners)?.[Number(place)] ?? null
}

interface SignsProps {
  side: Side
  player: TablePlayer
  places: Places
  onRead: (key: string) => void
  onUse: (plan: string) => void
}
export function Signs({ side, player: { plans, banners, whose, color }, places, onRead, onUse }: SignsProps) {
  return (
    <>
      {banners.map(({ id, title, more, rounds }, i) => {
        const { angle, isBehind, ...box } = places.bannerAt(side, i, banners.length, plans.length > 0)
        const key = `${side}-banner-${i}`
        return (
          <button key={`banner ${id}`} className={`war-banner ${isBehind ? 'behind' : ''}`} data-item={key} data-banner={`${side}-${id}`} style={{ ...at(box), rotate: `${angle}deg` }} aria-label={`${whose} ${title}. ${more}`} onClick={() => onRead(key)}>
            <LivePicture kind={bannerFilm(id)} />
            <span>
              {Array.from({ length: rounds }, (_, left) => (
                <i key={left} />
              ))}
            </span>
          </button>
        )
      })}
      {plans.map(({ id, title, more, note, canUse }, i) => {
        const key = `${side}-plan-${i}`
        return (
          <button
            key={`plan ${id}`}
            className={`plan-sign ${canUse ? 'usable' : ''}`}
            data-item={key}
            data-plan={`${side}-${id}`}
            style={{ ...at(places.planAt(side, i, plans.length)), '--own': color } as CSSProperties}
            aria-label={`${whose} ${title}${more ? `. ${more}` : ''}`}
            onClick={() => (canUse ? onUse(id) : onRead(key))}
          >
            <img className="px" src={art(`items/signs/${id}`)} alt="" draggable={false} />
            {note && <b>{note}</b>}
          </button>
        )
      })}
    </>
  )
}
