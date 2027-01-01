import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { plainText } from '../../cards/PixelTarot'
import type { Screen } from '../../table/screen'
import { rankList, type ChangeInfo, type PerkInfo } from '../info'
import { SUIT_LINES } from '../pieces/art'
import { Changes } from '../pieces/Changes'
import { SlotPicture } from '../pieces/Perk'
import { TarotCard } from '../pieces/TarotCard'
import { UseButton } from '../pieces/Mana'
import type { Told } from './useWindow'

/** How wide it is, and how wide the Tarot in it, in u. */
const WIDE = { computer: { tarot: 58, card: 35, art: 19 }, sideways: { tarot: 52, card: 34, art: 14 }, upright: { tarot: 49, card: 38, art: 15 } }
const GAP = 1.4

export function Window({ told, screen, onUse }: { told: Told; screen: Screen; onUse: (tarot: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const { shape, u, width: across, height: tall } = screen
  const sizes = WIDE[shape]
  const width = told.tarot ? sizes.tarot : sizes.card

  // It goes beside what it is about, wherever there is room for it.
  useLayoutEffect(() => {
    const place = () => {
      if (!box.current) return
      const table = box.current.offsetParent!.getBoundingClientRect()
      const at = told.beside.getBoundingClientRect()
      const height = box.current.offsetHeight / u
      const [left, right, top, bottom] = [at.left - table.left, at.right - table.left, at.top - table.top, at.bottom - table.top].map((value) => value / u)
      const [x, y] = [(left + right) / 2 - width / 2, (top + bottom) / 2 - height / 2]
      const spots = {
        right: { x: right + GAP, y, fits: right + GAP + width < across - 1 },
        left: { x: left - GAP - width, y, fits: left - GAP - width > 1 },
        above: { x, y: top - GAP - height, fits: top - GAP - height > 0.5 },
        below: { x, y: bottom + GAP, fits: bottom + GAP + height < tall - 0.5 },
      }
      const isLow = top > tall / 2 - 4
      const order: (keyof typeof spots)[] = told.isInHand
        ? ['above', 'right', 'left', 'below']
        : shape === 'upright'
          ? isLow ? ['above', 'below'] : ['below', 'above']
          : told.tarot
            ? ['left', 'right', 'above', 'below']
            : isLow ? ['below', 'right', 'left', 'above'] : ['above', 'right', 'left', 'below']
      const best = spots[order.find((side) => spots[side].fits) ?? order[0]]
      box.current.style.left = `${Math.max(1, Math.min(across - width - 1, best.x)) * u}px`
      box.current.style.top = `${Math.max(0.6, Math.min(tall - height - 0.6, best.y)) * u}px`
    }
    place()
    // A card in the hand may still be rising.
    const moving = told.beside.getAnimations()
    if (moving.length > 0) void Promise.allSettled(moving.map(({ finished }) => finished)).then(place)
  }, [told, width, u, shape, across, tall])

  const { tarot, card, item } = told
  return (
    <div ref={box} className={`box window ${tarot ? 'about-tarot' : ''}`} style={{ width: `calc(${width} * var(--u))` }}>
      {tarot && (
        <>
          <div className="window-art" style={{ width: `calc(${sizes.art} * var(--u))` }}>
            <TarotCard tarot={tarot.info} />
          </div>
          <div className="window-text">
            <h3>{tarot.info.name}</h3>
            <p>{plainText(tarot.info.tarot.full)}</p>
            {tarot.info.slots.map(({ perk }) => perk && <PerkRow key={perk.key} perk={perk} />)}
            {tarot.use && <UseButton use={tarot.use} onUse={() => onUse(tarot.use!.id)} />}
          </div>
        </>
      )}
      {item && (
        <div className="window-item">
          <h3>{item.title}</h3>
          <p>{item.text}</p>
          {item.more && <p className="dim">{item.more}</p>}
        </div>
      )}
      {card?.why.map((change, i) => (change.perk ? <PerkRow key={i} perk={change.perk} change={change} /> : <ChangeRow key={i} change={change} />))}
    </div>
  )
}

function PerkRow({ perk, change }: { perk: PerkInfo; change?: ChangeInfo }) {
  return (
    <div className="window-perk" style={{ '--sc': SUIT_LINES[perk.suit] } as CSSProperties}>
      <span className="window-slot">
        <SlotPicture slot={{ takes: perk.suit, perk }} />
      </span>
      <div>
        <h4>
          {change?.name ?? perk.name} <small>{rankList(perk.ranks)}</small>
          {change && <Changes change={change} />}
        </h4>
        <p>{plainText(perk.full)}</p>
      </div>
    </div>
  )
}
function ChangeRow({ change }: { change: ChangeInfo }) {
  return (
    <p className="window-change">
      {change.name}
      <Changes change={change} />
    </p>
  )
}
