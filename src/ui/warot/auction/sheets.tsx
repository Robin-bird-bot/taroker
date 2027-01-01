import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import type { WareKind } from '../../../games/warot/state'
import { plainText } from '../../cards/PixelTarot'
import { Card } from '../../cards/Card'
import { level, move } from '../../feel/run'
import { sound } from '../../feel/sound'
import type { Screen } from '../../table/screen'
import { art } from '../pieces/art'
import { PackCard, SpoilCard, WareCard } from '../pieces/Ware'
import type { LotInfo } from './auctionData'
import { Gem, gemLook } from './gems'

/* What opens over the auction: a lot up close, your spoils, and what some of them ask you to choose. */

/** A dark sheet over everything. A click beside what is on it closes it. */
function Sheet({ label, className, onClose, onKey, children }: { label: string; className: string; onClose: () => void; onKey?: (key: string) => boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current!.focus()
    if (level()) move(box.current!, [{ opacity: 0 }, { opacity: 1 }], 130, { easing: 'steps(4)' })
  }, [])
  const close = () => {
    sound.drop()
    onClose()
  }
  const press = (event: KeyboardEvent) => {
    if (!onKey?.(event.key)) {
      if (event.key !== 'Escape') return
      close()
    }
    event.preventDefault()
    event.stopPropagation()
  }
  return (
    <div
      ref={box}
      className={`auc-sheet ${className}`}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={press}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        if (event.target === event.currentTarget) close()
      }}
    >
      {children}
    </div>
  )
}

function Buttons({ yes, canDo, onDo, onClose }: { yes?: string; canDo?: boolean; onDo?: () => void; onClose: () => void }) {
  return (
    <div className="auc-answers">
      {yes && (
        <button className="auc-pass is-blue" disabled={!canDo} onClick={onDo}>
          {yes}
        </button>
      )}
      <button
        className="auc-pass"
        onClick={() => {
          sound.drop()
          onClose()
        }}
      >
        Back
      </button>
    </div>
  )
}

const ARROWS = { left: 'M4 0h1v9h-1zM3 1h1v7h-1zM2 2h1v5h-1zM1 3h1v3h-1zM0 4h1v1h-1z', right: 'M0 0h1v9h-1zM1 1h1v7h-1zM2 2h1v5h-1zM3 3h1v3h-1zM4 4h1v1h-1z' }

/** One lot up close, with its text. The arrows go to the next ones. */
export function Look({ lots, from, screen, onClose }: { lots: LotInfo[]; from: string; screen: Screen; onClose: () => void }) {
  const [now, setNow] = useState(from)
  const card = useRef<HTMLDivElement>(null)
  const index = Math.max(0, lots.findIndex(({ key }) => key === now))
  const lot = lots[index]
  const came = useRef(0)
  useEffect(() => {
    if (!card.current || !level()) return
    const way = came.current
    move(card.current, way ? [{ transform: `translateX(${way * 14}%)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }] : [{ transform: 'scale(.5)', opacity: 0.3 }, { transform: 'scale(1.05)', opacity: 1, offset: 0.75 }, { transform: 'none' }], 170, { easing: 'steps(8)' })
  }, [now])
  if (!lot) return null
  const go = (way: number) => {
    came.current = way
    sound.flick(1)
    setNow(lots[(index + way + lots.length) % lots.length].key)
  }
  const isTall = 'tarot' in lot.ware
  const wide = Math.min(screen.shape === 'upright' ? 34 : 44, (screen.height * (screen.shape === 'sideways' ? 0.84 : 0.66)) / (isTall ? 2.1 : 1.4), screen.full * 0.62)
  const keys = (key: string) => {
    if (key === 'ArrowLeft') go(-1)
    else if (key === 'ArrowRight') go(1)
    else if (key === 'Enter' || key === ' ') onClose()
    else return false
    return true
  }
  return (
    <Sheet label={lot.name} className="auc-look" onClose={onClose} onKey={keys}>
      <div
        ref={card}
        className={`auc-close ${isTall ? 'is-tall' : ''}`}
        style={{ width: `calc(${wide.toFixed(2)} * var(--u))` }}
        onClick={() => {
          sound.drop()
          onClose()
        }}
      >
        <WareCard ware={lot.ware} showText />
      </div>
      <div className="auc-words" aria-live="polite">
        <b>
          {lot.name} {lot.least > 0 && <em>Min {lot.least}</em>}
        </b>
        <span>{plainText(lot.text)}</span>
      </div>
      {lots.length > 1 &&
        (['left', 'right'] as const).map((side) => (
          <button key={side} className={`auc-arrow to-${side}`} aria-label={side === 'left' ? 'Last lot' : 'Next lot'} onClick={() => go(side === 'left' ? -1 : 1)}>
            <svg viewBox="0 0 5 9" shapeRendering="crispEdges" aria-hidden="true">
              <path fill="currentColor" d={ARROWS[side]} />
            </svg>
          </button>
        ))}
    </Sheet>
  )
}

/** All your spoils. One that can be played now is bright. */
export function Tray({ spoils, onPlay, onClose }: { spoils: { id: string; canPlay: boolean }[]; onPlay: (id: string) => void; onClose: () => void }) {
  const [picked, setPicked] = useState(spoils.length === 1 ? 0 : -1)
  return (
    <Sheet label="Your spoils" className="auc-tray" onClose={onClose}>
      <div className={`auc-row of-${spoils.length}`}>
        {spoils.map(({ id, canPlay }, i) => (
          <button
            key={i}
            className={`${picked === i ? 'is-on' : ''} ${canPlay ? '' : 'is-dim'}`}
            aria-pressed={picked === i}
            onClick={() => {
              sound.pick(picked === i ? 1 : 3)
              setPicked(picked === i && spoils.length > 1 ? -1 : i)
            }}
          >
            <SpoilCard spoil={id} />
          </button>
        ))}
      </div>
      <Buttons yes="Play" canDo={spoils[picked]?.canPlay ?? false} onDo={() => onPlay(spoils[picked].id)} onClose={onClose} />
    </Sheet>
  )
}

/** Which of your gems you give away for new ones. */
export function Gems({ gems, onDone, onClose }: { gems: number[]; onDone: (gems: number[]) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<number[]>([])
  const mine = gems.toSorted((a, b) => a - b)
  return (
    <Sheet label="Which gems?" className="auc-trade" onClose={onClose}>
      <div className="auc-heap">
        {mine.map((gem, i) => (
          <button
            key={i}
            className={picked.includes(i) ? 'is-on' : undefined}
            aria-pressed={picked.includes(i)}
            style={{ '--gem': gemLook(gem).color } as CSSProperties}
            onClick={() => {
              const next = picked.includes(i) ? picked.filter((one) => one !== i) : [...picked, i]
              sound.pick(1 + next.length)
              setPicked(next)
            }}
          >
            <Gem gem={gem} />
            <b>{gem}</b>
          </button>
        ))}
      </div>
      <Buttons yes="Exchange" canDo={picked.length > 0} onDo={() => onDone(picked.map((i) => mine[i]))} onClose={onClose} />
    </Sheet>
  )
}

const KINDS: Record<WareKind, { name: string; picture: ReactNode }> = {
  perk: { name: 'Perk', picture: <img className="px" src={art('perk-back')} alt="" draggable={false} /> },
  tarot: { name: 'Tarot', picture: <div className="ware-tarot"><Card item={{ kind: 'back', id: 'back', of: 'tarots' }} game="warot" decorative /></div> },
  pack: { name: 'Pack', picture: <PackCard pack="recruits" count={3} /> },
  spell: { name: 'Spell', picture: <img className="px" src={art('tomes/back')} alt="" draggable={false} /> },
  item: { name: 'War Item', picture: <img className="px" src={art('items/back')} alt="" draggable={false} /> },
  cards: { name: 'Cards', picture: <div className="ware-card"><Card item={{ kind: 'back', id: 'back', of: 'playing' }} game="warot" decorative /></div> },
}
/** What the lot that is added should be. */
export const Kinds = ({ kinds, onDone, onClose }: { kinds: WareKind[]; onDone: (kind: WareKind) => void; onClose: () => void }) => (
  <Sheet label="What should it be?" className="auc-kinds" onClose={onClose}>
    <div className="auc-row">
      {kinds.map((kind) => (
        <button
          key={kind}
          onClick={() => {
            sound.pick(4)
            onDone(kind)
          }}
        >
          {KINDS[kind].picture}
          <b>{KINDS[kind].name}</b>
        </button>
      ))}
    </div>
    <Buttons onClose={onClose} />
  </Sheet>
)
