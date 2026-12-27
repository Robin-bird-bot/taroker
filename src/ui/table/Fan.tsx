import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { Game } from '../../data'
import { Card } from '../cards/Card'
import type { AnyCard } from '../cards/catalogue'
import { besideFan, cardAt, FAN, follow, LOW, onButton, placeButton, placeCard, spread, type FanButton, type FanState } from './fanLayout'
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
  cards: FanCard[]
  /** Whether it is raised, and which card is being looked at. Kept by the table, so that it can lower the fan. */
  state: FanState
  onState: (state: FanState) => void
  onPick: (id: string) => void
  /** Something covers the table. */
  covered: boolean
  /** What the round button for the special cards is called: "Tarots" or "Items". */
  specialName?: string
  /** An extra round button at the left end, on screens with no room for it elsewhere. */
  sort?: () => void
}

/** A finger may move this many pixels and still count as a tap. */
const WOBBLE = 10
const shape = ({ picked, item }: FanCard) => ({ picked, tall: item.kind === 'tarot' })
/** How far a wheel turns before the hand moves along by one card. */
const NOTCH = 40

/**
 * Your hand: a curved fan at the bottom of the screen that rises when it is reached for.
 * Mouse: pointing raises it, a click picks a card. Touch: the first tap raises it, sliding looks through
 * the cards, a tap picks one, a tap elsewhere lowers it. Keyboard: Tab to it, then the arrow keys and Enter.
 */
export function Fan({ game, screen, cards, state, onState, onPick, covered, specialName = '', sort }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState(0)
  const [show, setShow] = useState({ playing: true, special: true })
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
    ...(sort ? [{ id: 'sort', side: -1 as const, row: 1 }] : []),
    ...(fan.before > 0 ? [{ id: 'before', side: -1 as const, row: 2 }] : []),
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

  const reached = (event: { clientX: number; clientY: number }) => {
    const { left, bottom } = box.current!.getBoundingClientRect()
    const point = { x: (event.clientX - left) / screen.u - screen.width / 2, y: (bottom - event.clientY) / screen.u }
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

  const press = useRef<{ x: number; y: number; wasRaised: boolean } | null>(null)
  const swallow = useRef(false)
  const turned = useRef(0)

  const onMove = useEffectEvent((event: PointerEvent) => {
    if (!covered && (event.pointerType !== 'touch' || press.current)) track(event)
  })
  const onDown = useEffectEvent((event: PointerEvent) => {
    swallow.current = false
    press.current = null
    if (covered || event.button !== 0) return
    if (event.target instanceof Element && event.target.closest('button:not(.fan-card)')) return
    const wasRaised = live.current.raised
    const card = track(event)
    if (card === null) return
    swallow.current = true
    if (event.pointerType === 'touch') press.current = { x: event.clientX, y: event.clientY, wasRaised }
    else onPick(visible[card].id)
  })
  const onUp = useEffectEvent((event: PointerEvent) => {
    const from = press.current
    press.current = null
    if (!from) return
    const { card } = reached(event)
    if (card !== null && from.wasRaised && Math.hypot(event.clientX - from.x, event.clientY - from.y) <= WOBBLE) {
      onPick(visible[card].id)
    }
    // With the finger gone nothing is being looked at, so every number shows again.
    change({ ...live.current, hot: null })
  })
  const onCancel = useEffectEvent(() => {
    press.current = null
    change({ ...live.current, hot: null })
  })
  const onLeave = useEffectEvent((event: PointerEvent) => {
    if (event.pointerType !== 'touch') change(LOW)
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
    if (index + by >= 0 && index + by < visible.length) focusCard(index + by)
    else if (by < 0 ? fan.before : fan.after) slide(by)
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
      className={`fan-area ${state.raised || visible.length === 0 ? 'raised' : ''}`}
      style={{ '--fan-card': size.card } as CSSProperties}
      onBlur={(event) => {
        if (byKeyboard.current && !event.currentTarget.contains(event.relatedTarget)) change(LOW)
      }}
    >
      <div role="group" aria-label="Your hand">
        {/* Drawn in a fixed order, so sorting the hand slides the cards instead of rebuilding them. */}
        {visible
          .map((card, index) => ({ card, index }))
          .sort((a, b) => (a.card.id < b.card.id ? -1 : 1))
          .map(({ card, index }) => {
            const { tall } = shape(card)
            const hot = state.raised && state.hot === index
            const place = placeCard(size, fan, index, { picked: card.picked, tall, hot, raised: state.raised }, screen.width)
            const transform = `translate(calc(${place.x.toFixed(3)} * var(--u)), calc(${place.down.toFixed(3)} * var(--u))) rotate(${place.angle.toFixed(4)}rad) scale(${place.scale})`
            return (
              <button
                key={card.id}
                className={`fan-card ${tall ? 'tall' : ''}`}
                data-place={index}
                aria-label={card.name}
                aria-pressed={card.picked}
                tabIndex={index === stopAt ? 0 : -1}
                style={{ transform, zIndex: hot ? 99 : index }}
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
      {sort && (
        <button className="round" style={round('sort')} onClick={sort}>
          <Disc />
          <span>Sort</span>
        </button>
      )}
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
