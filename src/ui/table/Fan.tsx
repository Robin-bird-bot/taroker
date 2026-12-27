import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { Game } from '../../data'
import { Card } from '../cards/Card'
import type { AnyCard } from '../cards/catalogue'
import {
  besideFan, cardAt, FAN, follow, LOW, onButton, pastEnd, placeButton, placeCard, placeHeld, placeUnder, spread,
  type FanButton, type FanState, type Point,
} from './fanLayout'
import { moveTo } from './order'
import type { Screen } from './screen'
import './table.css'

export interface FanCard {
  id: string
  item: AnyCard
  /** For screen readers: "Queen of Cups". */
  name: string
  picked: boolean
  /** Not a playing card: a Tarot in Taroker, an item in Warot. These sit at the right end. */
  special?: boolean
}

interface Props {
  game: Game
  screen: Screen
  /** In the player's own order. */
  cards: FanCard[]
  /** Whether it is raised, and which card is being looked at. Kept by the table, so that it can lower the fan. */
  state: FanState
  onState: (state: FanState) => void
  onPick: (id: string) => void
  /** The player moved a card. Gives every card's id, in the new order. */
  onArrange: (ids: string[]) => void
  /** Something covers the table. */
  covered: boolean
  /** What the round button for the special cards is called: "Tarots" or "Items". */
  specialName?: string
}

/** A press may move this many pixels and still count as a click or tap. Further, and it is a drag or a slide. */
const WOBBLE = 10
/** How long a finger rests on a card before it can be dragged, in milliseconds. */
const HOLD = 300
/** While a dragged card is held at the end of a long hand, how often the hand moves along by one card. */
const SCROLL = 260
const shape = ({ picked, item }: FanCard) => ({ picked, tall: item.kind === 'tarot' })
/** How far a wheel turns before the hand moves along by one card. */
const NOTCH = 40

/**
 * Your hand: a curved fan at the bottom of the screen that rises when it is reached for.
 * Mouse: pointing raises it, a click picks a card, dragging moves one. Touch: the first tap raises it, sliding
 * looks through the cards, a tap picks one, press and hold then drag moves one, a tap elsewhere lowers it.
 * Keyboard: Tab to it, then the arrow keys and Enter. Shift and an arrow key moves a card.
 */
export function Fan({ game, screen, cards, state, onState, onPick, onArrange, covered, specialName = '' }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState(0)
  const [show, setShow] = useState({ playing: true, special: true })
  /** The card being dragged, and where to. */
  const [held, setHeld] = useState<(Point & { id: string; end: -1 | 0 | 1 }) | null>(null)
  const size = FAN[screen.shape]
  const isShown = (card: FanCard) => (card.special ? show.special : show.playing)

  const shown = cards.filter(isShown)
  const fan = spread(size, shown.length, offset)
  const visible = shown.slice(fan.before, fan.before + fan.count)
  // The whole hand decides where the round buttons go, so they stay put when part of it is switched off.
  const reach = spread(size, cards.length).half

  const kinds = [
    { id: 'playing', name: 'Playing cards', side: -1 as const, back: 'playing' as const },
    { id: 'special', name: specialName, side: 1 as const, back: 'tarots' as const },
  ] as const
  const bothKinds = cards.some((card) => card.special) && cards.some((card) => !card.special)
  const buttons: FanButton[] = [
    ...(bothKinds ? kinds.map(({ id, side }) => ({ id, side, row: 0 })) : []),
    ...(fan.before > 0 ? [{ id: 'before', side: -1 as const, row: 1 }] : []),
    ...(fan.after > 0 ? [{ id: 'after', side: 1 as const, row: 1 }] : []),
  ]

  // Pointer events can arrive faster than the screen is redrawn, so the newest state is also kept here.
  const live = useRef(state)
  useLayoutEffect(() => void (live.current = state), [state])
  const change = (next: FanState) => {
    if (next === live.current) return
    live.current = next
    onState(next)
  }

  type Spot = { clientX: number; clientY: number }
  const pointAt = (spot: Spot): Point => {
    const { left, bottom } = box.current!.getBoundingClientRect()
    return { x: (spot.clientX - left) / screen.u - screen.width / 2, y: (bottom - spot.clientY) / screen.u }
  }
  const reached = (event: Spot) => {
    const point = pointAt(event)
    if (live.current.raised && onButton(size, screen.shape, reach, buttons, point, screen.width)) return { card: null, beside: true }
    const card = cardAt(size, fan, visible.map(shape), live.current, point)
    return { card, beside: besideFan(size, screen.shape, reach, buttons, point, screen.width) }
  }
  const track = (event: PointerEvent) => {
    const { card, beside } = reached(event)
    change(follow(live.current, card, beside))
    return card
  }
  const slide = (by: number) => {
    setOffset(Math.max(0, Math.min(fan.before + by, shown.length - fan.count)))
    change({ raised: true, hot: null })
  }

  /** A press that began on a card. `canPick` is false for the tap that raises the fan, and once a finger slides. */
  const press = useRef<(Spot & { id: string; canPick: boolean }) | null>(null)
  const holding = useRef(0)
  /** While dragging: how far the card's middle is from the pointer, so it does not jump when it is picked up. */
  const grip = useRef<number | null>(null)
  const swallow = useRef(false)
  const turned = useRef(0)

  const ids = cards.map((card) => card.id)
  const grab = useEffectEvent(() => {
    const from = press.current
    const index = visible.findIndex((card) => card.id === from?.id)
    if (!from || index < 0) return
    const point = pointAt(from)
    const { x } = placeCard(size, fan, index, { ...shape(visible[index]), hot: false, raised: true }, screen.width)
    grip.current = x - point.x
    setHeld({ id: from.id, x, y: point.y, end: 0 })
    change({ raised: true, hot: null })
  })
  const drag = (event: PointerEvent) => {
    const { id } = press.current!
    const { x, y } = pointAt(event)
    const middle = x + grip.current!
    setHeld({ id, x: middle, y, end: pastEnd(fan, middle) })
    const under = visible[placeUnder(fan, middle)]
    if (under && under.id !== id) onArrange(moveTo(ids, id, under.id))
  }
  /** Ends a press, and says whether it was a drag. */
  const letGo = () => {
    window.clearTimeout(holding.current)
    const dragged = grip.current !== null
    press.current = null
    grip.current = null
    setHeld(null)
    return dragged
  }

  const onMove = useEffectEvent((event: PointerEvent) => {
    const touch = event.pointerType === 'touch'
    // The button was let go somewhere the page could not see.
    if (press.current && !touch && event.buttons === 0) letGo()
    const from = press.current
    if (from && grip.current === null && Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) > WOBBLE) {
      window.clearTimeout(holding.current)
      from.canPick = false
      if (!touch) grab()
    }
    if (grip.current !== null) drag(event)
    else if (!covered && (!touch || from)) track(event)
  })
  const onDown = useEffectEvent((event: PointerEvent) => {
    if (!event.isPrimary) return
    swallow.current = false
    letGo()
    if (covered || event.button !== 0) return
    if (event.target instanceof Element && event.target.closest('button:not(.fan-card)')) return
    const touch = event.pointerType === 'touch'
    const canPick = !touch || live.current.raised
    const card = track(event)
    if (card === null) return
    swallow.current = true
    press.current = { id: visible[card].id, clientX: event.clientX, clientY: event.clientY, canPick }
    if (touch) holding.current = window.setTimeout(() => grab(), HOLD)
  })
  const onUp = useEffectEvent((event: PointerEvent) => {
    const from = press.current
    if (!from || !event.isPrimary) return
    if (!letGo() && from.canPick) onPick(from.id)
    // With the finger gone nothing is being looked at, so every number shows again.
    if (event.pointerType === 'touch') change({ ...live.current, hot: null })
    else track(event)
  })
  const onCancel = useEffectEvent(() => {
    letGo()
    change({ ...live.current, hot: null })
  })
  useEffect(() => () => window.clearTimeout(holding.current), [])

  const scrollOn = useEffectEvent((by: number) => {
    const next = shown[shown.findIndex((card) => card.id === held?.id) + by]
    if (!held || !next) return
    onArrange(moveTo(ids, held.id, next.id))
    setOffset(fan.before + by)
  })
  const end = held?.end ?? 0
  useEffect(() => {
    if (end === 0) return
    const timer = window.setInterval(() => scrollOn(end), SCROLL)
    return () => window.clearInterval(timer)
  }, [end])

  const onLeave = useEffectEvent((event: PointerEvent) => {
    if (event.pointerType !== 'touch' && grip.current === null) change(LOW)
  })
  /** A press on the fan must not also open a hand on the table behind it. */
  const onClick = useEffectEvent((event: MouseEvent) => {
    if (!swallow.current || event.detail === 0) return
    swallow.current = false
    event.stopPropagation()
  })
  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (covered || fan.before + fan.after === 0 || reached(event).card === null) return
    turned.current += event.deltaY || event.deltaX
    const by = Math.trunc(turned.current / NOTCH)
    if (by === 0) return
    turned.current -= by * NOTCH
    slide(by)
  })

  useEffect(() => {
    const page = document.documentElement
    // Wrapped, because an effect event may not be handed over directly.
    const on = {
      pointermove: (event: PointerEvent) => onMove(event),
      pointerdown: (event: PointerEvent) => onDown(event),
      pointerup: (event: PointerEvent) => onUp(event),
      pointercancel: () => onCancel(),
    }
    const leave = (event: PointerEvent) => onLeave(event)
    const click = (event: MouseEvent) => onClick(event)
    const wheel = (event: WheelEvent) => onWheel(event)
    const names = Object.keys(on) as (keyof typeof on)[]
    names.forEach((name) => window.addEventListener(name, on[name]))
    page.addEventListener('pointerleave', leave)
    window.addEventListener('click', click, true)
    window.addEventListener('wheel', wheel, { passive: true })
    return () => {
      names.forEach((name) => window.removeEventListener(name, on[name]))
      page.removeEventListener('pointerleave', leave)
      window.removeEventListener('click', click, true)
      window.removeEventListener('wheel', wheel)
    }
  }, [])

  // The keyboard has one stop for the whole fan. Arrow keys move along it, past the ends when more cards are hidden.
  const [stop, setStop] = useState(0)
  const byKeyboard = useRef(false)
  const stopAt = Math.min(stop, visible.length - 1)
  const focusCard = (index: number) => box.current?.querySelector<HTMLElement>(`[data-place="${index}"]`)?.focus()
  const onKey = (event: KeyboardEvent, index: number) => {
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (by === 0) return
    event.preventDefault()
    const isInside = index + by >= 0 && index + by < visible.length
    const next = shown[fan.before + index + by]
    if (event.shiftKey) {
      if (!next) return
      onArrange(moveTo(ids, visible[index].id, next.id))
      if (!isInside) return slide(by)
      setStop(index + by)
      change({ raised: true, hot: index + by })
    } else if (isInside) focusCard(index + by)
    else if (next) slide(by)
  }

  const toggle = (kind: 'playing' | 'special') => {
    // Switching a part off also puts its picked cards back.
    if (show[kind]) for (const card of cards) if (card.picked && !!card.special === (kind === 'special')) onPick(card.id)
    setShow({ ...show, [kind]: !show[kind] })
    change({ raised: true, hot: null })
  }

  const round = (id: string): CSSProperties | undefined => {
    const button = buttons.find((other) => other.id === id)
    if (!button) return undefined
    const { left, top } = placeButton(size, screen.shape, reach, button, screen)
    const width = `calc(${size.button.size} * var(--u))`
    return { left: `calc(${left} * var(--u))`, top: `calc(${top} * var(--u))`, width, height: width }
  }

  return (
    <div
      ref={box}
      className={`fan-area ${state.raised || visible.length === 0 ? 'raised' : ''} ${held ? 'dragging' : ''}`}
      style={{ '--fan-card': size.card } as CSSProperties}
      onBlur={(event) => {
        if (byKeyboard.current && !event.currentTarget.contains(event.relatedTarget)) change(LOW)
      }}
      // A long press or a drag would otherwise bring up the browser's own menu, or drag the picture.
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
    >
      <div role="group" aria-label="Your hand">
        {/* Drawn in a fixed order, so sorting the hand slides the cards instead of rebuilding them. */}
        {visible
          .map((card, index) => ({ card, index }))
          .sort((a, b) => (a.card.id < b.card.id ? -1 : 1))
          .map(({ card, index }) => {
            const { tall } = shape(card)
            const hot = state.raised && state.hot === index
            const isHeld = held?.id === card.id
            const place = isHeld
              ? placeHeld(size, shape(card), held, screen.width)
              : placeCard(size, fan, index, { picked: card.picked, tall, hot, raised: state.raised }, screen.width)
            const transform = `translate(calc(${place.x.toFixed(3)} * var(--u)), calc(${place.down.toFixed(3)} * var(--u))) rotate(${place.angle.toFixed(4)}rad) scale(${place.scale})`
            return (
              <button
                key={card.id}
                className={`fan-card ${tall ? 'tall' : ''} ${isHeld ? 'held' : ''}`}
                data-place={index}
                aria-label={card.name}
                aria-pressed={card.picked}
                tabIndex={index === stopAt ? 0 : -1}
                style={{ transform, zIndex: isHeld ? 100 : hot ? 99 : index }}
                onClick={(event) => {
                  // Clicks from a mouse or finger were already handled by where they landed.
                  if (event.detail === 0) onPick(card.id)
                }}
                onKeyDown={(event) => onKey(event, index)}
                onFocus={(event) => {
                  setStop(index)
                  byKeyboard.current = event.currentTarget.matches(':focus-visible')
                  if (byKeyboard.current) change({ raised: true, hot: index })
                }}
              >
                <Card item={card.item} game={game} decorative />
              </button>
            )
          })}
      </div>
      {bothKinds &&
        kinds.map(({ id, name, back }) => (
          <button key={id} className="round" style={round(id)} aria-label={name} aria-pressed={show[id]} onClick={() => toggle(id)}>
            <Disc />
            <Card item={{ kind: 'back', id: 'back', of: back }} game={game} decorative />
          </button>
        ))}
      {fan.before > 0 && (
        <button className="round" style={round('before')} aria-label={`${fan.before} more cards to the left`} onClick={() => slide(-3)}>
          <Disc />
          <span>&lt;{fan.before}</span>
        </button>
      )}
      {fan.after > 0 && (
        <button className="round" style={round('after')} aria-label={`${fan.after} more cards to the right`} onClick={() => slide(3)}>
          <Disc />
          <span>{fan.after}&gt;</span>
        </button>
      )}
    </div>
  )
}

/** A circle made of 20 x 20 pixels, drawn as one bar per row. */
const ROWS = Array.from({ length: 20 }, (_, y) => {
  const across = (radius: number) => {
    const cells = Array.from({ length: 20 }, (_, x) => x).filter((x) => Math.hypot(x - 9.5, y - 9.5) < radius)
    return cells.length > 0 ? `M${cells[0]} ${y}h${cells.length}v1.02h-${cells.length}z` : ''
  }
  return { edge: across(9.9), middle: across(8.4) }
})
const EDGE = ROWS.map((row) => row.edge).join('')
const MIDDLE = ROWS.map((row) => row.middle).join('')

function Disc() {
  return (
    <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true">
      <path className="disc-edge" d={EDGE} />
      <path className="disc-middle" d={MIDDLE} />
    </svg>
  )
}
