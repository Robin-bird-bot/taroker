import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { move } from '../../feel/run'
import { middle, type Spot } from '../../feel/stage'
import type { Pointer } from '../../table/Fan'
import { art } from '../pieces/art'
import { useCover } from '../pieces/Ware'
import type { OpenTome, Side, TableActions, TableTome } from '../tableData'
import type { Places } from './places'

/* Spells beside the table: yours, the backs of theirs, and the one that lies open. */

const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`
/** How far a press moves, in pixels, before it is a drag. */
const WOBBLE = 9
/** On a phone the tap that opened a tome still sends its click, and the picture may be right under the finger. */
const TOO_SOON = 300

function Cover({ spell, className = '' }: { spell: string; className?: string }) {
  return <img className={`px ${className}`} src={useCover(spell)} alt="" draggable={false} />
}
const Charges = ({ left }: { left: number }) => (
  <span className="spell-charges" aria-hidden="true">
    {Array.from({ length: left }, (_, i) => (
      <i key={i} />
    ))}
  </span>
)

interface ShelfProps {
  side: Side
  slots: number
  /** How many lie there. */
  count: number
  place: NonNullable<ReturnType<Places['tomes']>>
  tomes: TableTome[]
  onPress?: (event: ReactPointerEvent, tome: TableTome) => void
  onOpen?: (key: string) => void
}
/** Somebody's places for spells. Those that were dealt empty are left out, and the others move up. */
export function SpellShelf({ side, slots, count, place: { left, top, tome, gap }, tomes, onPress, onOpen }: ShelfProps) {
  const empty = Math.max(0, slots - count)
  return (
    <div className={`spell-shelf ${side}`} style={{ left: u(left), top: u(top), gap: u(gap), '--tome': tome } as CSSProperties} role="group" aria-label={side === 'you' ? 'Your spells' : `Their spells: ${count}`}>
      {tomes.map((one) => (
        <button
          key={one.key}
          className={`spell-slot spell-tome ${one.canUse ? 'usable' : ''} ${one.isOpen ? 'open' : ''}`}
          data-tome={one.key}
          aria-label={`${one.name}: ${one.text}${one.charges ? ` ${one.charges} ${one.charges === 1 ? 'use' : 'uses'} left.` : ''}`}
          aria-expanded={one.isOpen}
          onPointerDown={(event) => onPress?.(event, one)}
          onClick={(event) => event.detail === 0 && onOpen?.(one.key)}
        >
          <Cover spell={one.id} />
          {one.charges !== null && <Charges left={one.charges} />}
        </button>
      ))}
      {Array.from({ length: count - tomes.length }, (_, i) => (
        <span key={`back-${i}`} className="spell-slot spell-back">
          <img className="px" src={art('tomes/back')} alt="" draggable={false} />
        </span>
      ))}
      {Array.from({ length: empty }, (_, i) => (
        <i key={`empty-${i}`} className="spell-slot spell-empty" />
      ))}
    </div>
  )
}

interface YourSpellsProps {
  slots: number
  tomes: TableTome[]
  open: OpenTome | null
  place: ShelfProps['place']
  actions: TableActions
  /** The lane under a pointer that the spell can be used on. */
  targetAt: (pointer: Pointer) => HTMLElement | null
  /** A lane is under the tome that is being dragged, or none any more. */
  onAim: (lane: string | null) => void
  onOpen: () => void
  covered: boolean
}
/** Your spells. A click opens one, and one that is dragged goes off where it is let go. */
export function YourSpells({ slots, tomes, open, place, actions, targetAt, onAim, onOpen, covered }: YourSpellsProps) {
  const press = useRef<(Pointer & { tome: TableTome; wide: number; isDrag: boolean }) | null>(null)
  const [dragged, setDragged] = useState<{ tome: TableTome; wide: number } | null>(null)
  const picture = useRef<HTMLDivElement>(null)
  const isOverTable = ({ clientX, clientY }: Pointer) => document.elementsFromPoint(clientX, clientY).some((element) => element.closest('.battlefield'))
  const show = (key: string, isHeld = false) => {
    onOpen()
    actions.openTome(key, isHeld)
  }
  const end = () => {
    press.current = null
    setDragged(null)
    onAim(null)
  }
  const onMove = useEffectEvent((event: PointerEvent) => {
    const from = press.current
    if (!from) return
    if (!from.isDrag) {
      if (Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) < WOBBLE) return
      // One that cannot be used now opens to be read.
      if (!from.tome.canUse) {
        press.current = null
        return show(from.tome.key)
      }
      from.isDrag = true
      setDragged({ tome: from.tome, wide: from.wide })
      show(from.tome.key, true)
    }
    const target = targetAt(event)
    onAim(target?.dataset.key ?? null)
    if (!picture.current) return
    picture.current.style.left = `${event.clientX}px`
    picture.current.style.top = `${event.clientY}px`
    picture.current.classList.toggle('fits', target !== null)
  })
  const onUp = useEffectEvent((event: PointerEvent) => {
    const from = press.current
    if (!from || !event.isPrimary) return
    const isDropped = event.type === 'pointerup' && !covered
    end()
    if (!from.isDrag) {
      if (!isDropped) return
      return open?.key === from.tome.key ? actions.closeTome() : show(from.tome.key)
    }
    const target = isDropped ? targetAt(event) : null
    if (target) actions.tapLane(target.dataset.side as Side, Number(target.dataset.lane))
    else if (isDropped && isOverTable(event)) actions.cast()
    else actions.closeTome()
  })
  useEffect(() => {
    const move = (event: PointerEvent) => onMove(event)
    const up = (event: PointerEvent) => onUp(event)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [])
  const onPress = (event: ReactPointerEvent, tome: TableTome) => {
    if (!event.isPrimary || event.button !== 0 || covered) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    press.current = { clientX: event.clientX, clientY: event.clientY, tome, wide: event.currentTarget.getBoundingClientRect().width, isDrag: false }
  }
  return (
    <>
      <SpellShelf side="you" slots={slots} count={tomes.length} place={place} tomes={tomes} onPress={onPress} onOpen={show} />
      {dragged && (
        <div ref={picture} className="spell-drag" style={{ width: `max(${dragged.wide}px, ${u(8)})`, left: -999 }}>
          <Cover spell={dragged.tome.id} />
        </div>
      )}
    </>
  )
}

/** A tome large enough to read, with what can be done with it. A click on anything that is no target puts it back. */
export function OpenedTome({ tome, place, actions }: { tome: OpenTome; place: Places['reading']; actions: TableActions }) {
  const box = useRef<HTMLDivElement>(null)
  const since = useRef(0)
  const { key, id, name, text, canUse, button } = tome
  useEffect(() => {
    since.current = performance.now()
    move(box.current!, [{ transform: 'translateY(12%) scale(.5)', opacity: 0.3 }, { transform: 'scale(1.04)', opacity: 1, offset: 0.75 }, { transform: 'none' }], 180, { easing: 'steps(8)' })
  }, [key])
  const close = useEffectEvent(() => actions.closeTome())
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      // The table itself knows what a press on one of these means.
      if (event.target instanceof Element && !event.target.closest('.spell-open, .spell-shelf.you, .lane, .fan-card')) close()
    }
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && close()
    window.addEventListener('pointerdown', outside)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('pointerdown', outside)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  const late = (act: () => void) => () => performance.now() - since.current >= TOO_SOON && act()
  return (
    <div ref={box} className={`spell-open ${canUse ? '' : 'unusable'}`} style={{ left: u(place.left), top: u(place.top), width: u(place.width) }} role="group" aria-label={`${name}: ${text}`}>
      <OpenCover spell={id} onClick={late(() => (canUse && button === 'Cast' ? actions.cast() : actions.closeTome()))} />
      <div className="spell-answers">
        {canUse && button && (
          <button className="tb go named" onClick={late(actions.cast)}>
            {button}
          </button>
        )}
        <button className="tb named" onClick={late(actions.closeTome)}>
          Back
        </button>
      </div>
    </div>
  )
}
const OpenCover = ({ spell, onClick }: { spell: string; onClick: () => void }) => <img className="px" src={useCover(spell)} alt="" draggable={false} onClick={onClick} />

/** Where the arrow of the tome that lies open begins. */
export const tomeTip = (table: HTMLElement | null): Spot | null => {
  const open = table?.querySelector('.spell-open > img')
  return open ? middle(open) : null
}
