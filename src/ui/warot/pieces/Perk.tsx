import { useState, type CSSProperties, type ReactNode } from 'react'
import type { Rank } from '../../../engine/cards'
import { plainText } from '../../cards/PixelTarot'
import { fitsIn, perkTitle, type PerkInfo, type SlotInfo, type TarotInfo } from '../info'
import { art, maskOf, rankShape, SUIT_LINES } from './art'
import '../../feel/pixels.css'
import './pieces.css'

/** One turn of the numbers on a perk that has more than one, in milliseconds. */
const TURN = 8000

/** A perk's numbers. Two or three of them circle each other slowly, and stay upright. */
function Ranks({ ranks, draw }: { ranks: Rank[]; draw: (rank: Rank) => ReactNode }) {
  // Whenever they appear, they all join in at the same point of the turn.
  const [passed] = useState(() => performance.now() % TURN)
  if (ranks.length === 1) return draw(ranks[0])
  return ranks.map((rank, i) => (
    <b key={rank} className="orbit" style={{ '--a': `${(i / ranks.length) * 360 - (ranks.length === 2 ? 90 : 0)}deg`, animationDelay: `-${passed.toFixed(0)}ms` } as CSSProperties}>
      {draw(rank)}
    </b>
  ))
}

/** How high the numbers are for one, two and three of them, in card pixels. */
const HEIGHTS = [29, 17, 14]

/** A perk card: 100 x 140 pixels, as wide as what it is in. */
export function PerkCard({ perk }: { perk: PerkInfo }) {
  const { suit, ranks, name, short } = perk
  const height = HEIGHTS[ranks.length - 1]
  return (
    <div className={`perk-card ${suit}`} style={{ '--sc': SUIT_LINES[suit] } as CSSProperties} role="img" aria-label={`${perkTitle(perk)}. ${short}`}>
      <img className="px" src={art(`perk-${suit}`)} alt="" draggable={false} />
      <div className={`perk-ranks of-${ranks.length}`}>
        <Ranks
          ranks={ranks}
          draw={(rank) => <i className="shape" style={{ '--m': maskOf(`rank-${rank}`), width: `${(rankShape(rank) * height).toFixed(1)}cqw`, height: `${height}cqw` } as CSSProperties} />}
        />
      </div>
      <b className={`perk-name ${name.length > 11 ? 'long' : ''}`}>{name}</b>
      <p>{plainText(short)}</p>
    </div>
  )
}

/** One slot, empty or with the perk in it. */
export function SlotPicture({ slot: { takes, perk } }: { slot: SlotInfo }) {
  const label = perk ? perkTitle(perk) : takes === 'any' ? 'Empty slot' : `Empty ${takes} slot`
  return (
    <span className="slot-picture" role="img" aria-label={label}>
      <img className="px" src={art(perk ? `slot-${perk.suit}-on` : `slot-${takes}`)} alt="" draggable={false} />
      {perk && (
        <span className={`slot-ranks of-${perk.ranks.length}`}>
          <Ranks ranks={perk.ranks} draw={(rank) => <b>{rank}</b>} />
        </span>
      )}
    </span>
  )
}

interface SlotsProps {
  tarot: TarotInfo
  /** A perk looking for a place: the slots it fits light up. */
  trying?: PerkInfo | null
  /** Only the ones that are still empty. */
  freeOnly?: boolean
  onSlot?: (slot: number) => void
}
/** The slots along the bottom edge of a Tarot. */
export function TarotSlots({ tarot: { slots, name }, trying, freeOnly = false, onSlot }: SlotsProps) {
  return (
    <div className={`tarot-slots of-${slots.length}`}>
      {slots.map((slot, i) => {
        const isLit = !!trying && fitsIn(trying, slot.takes) && !(freeOnly && slot.perk)
        const look = `tarot-slot ${isLit ? 'fits' : ''}`
        return onSlot ? (
          <button key={i} className={look} data-slot={i} aria-label={`${name}, slot ${i + 1}: ${slot.perk ? perkTitle(slot.perk) : 'empty'}`} onClick={() => onSlot(i)}>
            <SlotPicture slot={slot} />
          </button>
        ) : (
          <span key={i} className={look} data-slot={i}>
            <SlotPicture slot={slot} />
          </span>
        )
      })}
    </div>
  )
}
