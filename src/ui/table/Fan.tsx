import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import type { Game } from '../../data'
import { Card } from '../cards/Card'
import type { AnyCard } from '../cards/catalogue'
import { sound } from '../feel/sound'
import {
  besideFan, cardAt, FAN, follow, gapAt, LOW, onButton, PART, pastEnd, placeButton, placeCard, placeGlow, raisedSize, spread,
  type FanButton, type Fanned, type FanSize, type FanState, type Point,
} from './fanLayout'
import { moveTo, moveToGap } from './order'
import { taken } from './press'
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
  /** A small number on the card for what it gains or loses right now. */
  chip?: number
  /** It cannot be used for the moment. */
  isMuted?: boolean
  /** Not in the hand yet: the next card that will be drawn. It can only be looked at. */
  isComing?: boolean
}

/** Where the pointer is on the screen, in pixels. */
export type Pointer = { clientX: number; clientY: number }

/** For cards that can be taken out over the table and put somewhere. The card stays in the fan; the table points an arrow. */
export interface Aim {
  can: (id: string) => boolean
  /** The card is being aimed, and the pointer is here. Null when it is back over the fan, or the drag was called off. */
  over: (id: string, at: Pointer | null) => void
  /** Let go here. */
  drop: (id: string, at: Pointer) => void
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
  /** How big the raised fan is. 1 is normal. */
  scale?: number
  /** The fan drops as soon as a card is picked, so that the table behind it can be reached: always, or only a big one. */
  lowersOnPick?: 'always' | 'big'
  aim?: Aim
  /** Two quick taps on a card. False if they do nothing special, and then the second is a normal tap. */
  onTwice?: (id: string) => boolean
  /** What lies over a card, such as its numbers. */
  over?: (id: string) => ReactNode
}

/** A press may move this many pixels and still count as a click or tap. Further, and it is a drag or a slide. */
const WOBBLE = 10
/** How long a finger rests on a card before it can be dragged, in milliseconds. */
const HOLD = 300
/** Two taps are one double tap when they come within this many milliseconds and pixels of each other. */
const TWICE = { time: 380, far: 20 }
/** How far up a finger slides to take a card out over the table, in pixels. Less where the fan is close to the lanes. */
const SWIPE = 24
/** While a dragged card is held at the end of a long hand, how often the hand moves along by one card. */
const SCROLL = 260
const outline = ({ picked, item }: FanCard) => ({ picked, tall: item.kind === 'tarot' })
/** From this size on, a raised fan covers the table. After a pick it then stays down for a moment. */
const BIG = 1.15
const QUIET = 350
/** How far a wheel turns before the hand moves along by one card. */
const NOTCH = 40

/**
 * Your hand: a curved fan at the bottom of the screen that rises when it is reached for.
 * Mouse: pointing raises it, a click picks a card, dragging moves one. Touch: the first tap raises it, sliding
 * looks through the cards, a tap picks one, press and hold then drag moves one, a tap elsewhere lowers it.
 * Keyboard: Tab to it, then the arrow keys and Enter. Shift and an arrow key moves a card.
 *
 * A dragged card stays where it is. A glowing line shows the gap it would go into.
 */
export function Fan({ game, screen, cards, state, onState, onPick, onArrange, covered, specialName = '', scale = 1, lowersOnPick, aim, onTwice, over }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState(0)
  const [show, setShow] = useState({ playing: true, special: true })
  /** The card being dragged, the gap it would go into, and whether it is held at an end of a long hand. */
  const [held, setHeld] = useState<{ id: string; slot: number | null; end: -1 | 0 | 1 } | null>(null)
  const isShown = (card: FanCard) => (card.special ? show.special : show.playing)

  const shown = cards.filter(isShown)
  const fanned = (from: FanSize): Fanned => {
    const fan = spread(from, shown.length, offset)
    return { size: from, cards: fan, shown: shown.slice(fan.before, fan.before + fan.count).map(outline) }
  }
  // At rest, and raised. The player can make the raised one bigger.
  const low = fanned(FAN[screen.shape])
  const high = fanned(raisedSize(screen.shape, scale))
  const { size, cards: fan } = state.raised ? high : low
  const visible = shown.slice(fan.before, fan.before + fan.count)
  // The whole hand decides where the round buttons go, so they stay put when part of it is switched off.
  const reach = spread(high.size, cards.length).half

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
    // Running across the cards sounds like fanning a deck.
    if (next.raised && next.hot !== null && next.hot !== live.current.hot) sound.riffle(next.hot)
    live.current = next
    onState(next)
  }

  const pointAt = (spot: Pointer): Point => {
    const { left, bottom } = box.current!.getBoundingClientRect()
    return { x: (spot.clientX - left) / screen.u - screen.width / 2, y: (bottom - spot.clientY) / screen.u }
  }
  const reached = (event: Pointer) => {
    const point = pointAt(event)
    if (live.current.raised && onButton(high.size, screen.shape, reach, buttons, point, screen.width)) return { card: null, beside: true }
    const card = cardAt(low, high, live.current, point)
    return { card, beside: besideFan(high.size, screen.shape, reach, buttons, point, screen.width) }
  }
  const quietUntil = useRef(0)
  const track = (event: PointerEvent) => {
    if (performance.now() < quietUntil.current) return null
    const { card, beside } = reached(event)
    change(follow(live.current, card, beside))
    return card
  }
  const pick = (id: string) => {
    const card = cards.find((each) => each.id === id)
    if (card?.isComing) return
    const isPicking = !card?.picked
    onPick(id)
    if (!isPicking || !(lowersOnPick === 'always' || (lowersOnPick === 'big' && scale > BIG))) return
    quietUntil.current = performance.now() + QUIET
    change(LOW)
  }
  const slide = (by: number) => {
    setOffset(Math.max(0, Math.min(fan.before + by, shown.length - fan.count)))
    change({ raised: true, hot: null })
  }

  /**
   * A press that began on a card. `canPick` is false for the tap that raises the fan, and once a finger slides.
   * `on` is the card a sliding finger was last on.
   */
  const press = useRef<(Pointer & { id: string; canPick: boolean; on?: string; isTwice?: boolean }) | null>(null)
  /** The last tap on a card, and when. */
  const tapped = useRef<(Pointer & { id: string; at: number }) | null>(null)
  const holding = useRef(0)
  /** While dragging: whether the card is out over the table, and the gap it would go into. */
  const dragging = useRef<{ isOut: boolean; slot: number | null } | null>(null)
  const swallow = useRef(false)
  const turned = useRef(0)

  const ids = cards.filter((card) => !card.isComing).map((card) => card.id)
  const inRaised = shown.slice(high.cards.before, high.cards.before + high.cards.count)
  const grab = useEffectEvent(() => {
    const from = press.current
    if (!from || !ids.includes(from.id)) return
    dragging.current = { isOut: false, slot: null }
    setHeld({ id: from.id, slot: null, end: 0 })
    change({ raised: true, hot: null })
  })
  /** Whether a card is taken out over the table. It takes a little more to leave the fan than to stay out. */
  const isOver = ({ y }: Point, start: Point, wasOut: boolean) =>
    wasOut ? y > low.size.rest + 2.5 : y > high.size.raised + 1 || (y > high.size.raised - 2 && y - start.y > low.size.out)
  const drag = (event: Pointer) => {
    const from = press.current!
    const now = dragging.current!
    const point = pointAt(event)
    if (aim?.can(from.id)) {
      const isOut = isOver(point, pointAt(from), now.isOut)
      if (isOut !== now.isOut) {
        change(isOut ? LOW : { raised: true, hot: null })
        if (!isOut) aim.over(from.id, null)
      }
      now.isOut = isOut
      if (isOut) {
        now.slot = null
        setHeld({ id: from.id, slot: null, end: 0 })
        aim.over(from.id, event)
        return
      }
    }
    // There is no line where letting go would change nothing.
    const gap = gapAt(high, point)
    const place = inRaised.findIndex((card) => card.id === from.id)
    now.slot = place >= 0 && (gap === place || gap === place + 1) ? null : gap
    setHeld({ id: from.id, slot: now.slot, end: gap === null ? 0 : pastEnd(high.cards, point.x) })
  }
  /** Ends a press, and says whether it was a drag. */
  const letGo = () => {
    window.clearTimeout(holding.current)
    const dragged = dragging.current
    if (dragged?.isOut && press.current) aim?.over(press.current.id, null)
    press.current = null
    dragging.current = null
    if (dragged) setHeld(null)
    return dragged !== null
  }
  /** Lets go of a dragged card where it is: onto the table, or into a gap. */
  const drop = (event: Pointer) => {
    const id = press.current?.id
    const now = dragging.current
    if (!id || !now) return
    if (now.isOut) aim?.drop(id, event)
    else if (now.slot !== null) {
      const own = (card: FanCard) => !card.isComing
      onArrange(moveToGap(ids, id, inRaised.slice(now.slot).find(own)?.id ?? null, inRaised.findLast(own)!.id))
    }
  }

  const onMove = useEffectEvent((event: PointerEvent) => {
    const touch = event.pointerType === 'touch'
    // The button was let go somewhere the page could not see.
    if (press.current && !touch && event.buttons === 0) letGo()
    const from = press.current
    if (from && !dragging.current && Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) > WOBBLE) {
      window.clearTimeout(holding.current)
      from.canPick = false
      tapped.current = null
      if (!touch) grab()
      // A finger sliding up out of the fan takes the card it was on with it. Sliding along only looks.
      const up = from.clientY - event.clientY
      const isLeaving = (up > Math.min(SWIPE, low.size.out * screen.u) && up > Math.abs(event.clientX - from.clientX) * 0.8) || pointAt(event).y > high.size.raised + 1
      if (touch && isLeaving) {
        const id = from.on && aim?.can(from.on) ? from.on : from.id
        if (aim?.can(id)) {
          from.id = id
          grab()
        }
      }
    }
    if (dragging.current) drag(event)
    else if (!covered && (!touch || from)) {
      const card = track(event)
      if (from && card !== null) from.on = inRaised[card]?.id
    }
  })
  const onDown = useEffectEvent((event: PointerEvent) => {
    if (!event.isPrimary) return
    swallow.current = false
    letGo()
    if (covered || event.button !== 0) return
    if (event.target instanceof Element && event.target.closest('button:not(.fan-card)')) return
    const touch = event.pointerType === 'touch'
    const last = tapped.current
    if (onTwice && last && performance.now() - last.at < TWICE.time && Math.hypot(event.clientX - last.clientX, event.clientY - last.clientY) < TWICE.far) {
      // It belongs to the card of the first tap, whatever has come under the finger since: its neighbour, or a lane.
      swallow.current = true
      taken.add(event)
      press.current = { id: last.id, clientX: event.clientX, clientY: event.clientY, canPick: true, isTwice: true }
      return
    }
    const canPick = !touch || live.current.raised
    const card = track(event)
    if (card === null) return
    swallow.current = true
    taken.add(event)
    press.current = { id: visible[card].id, clientX: event.clientX, clientY: event.clientY, canPick }
    if (touch) holding.current = window.setTimeout(() => grab(), HOLD)
  })
  const onUp = useEffectEvent((event: PointerEvent) => {
    const from = press.current
    if (!from || !event.isPrimary) return
    const { isOut = false, slot = null } = dragging.current ?? {}
    drop(event)
    const wasDrag = letGo()
    // A drag that ends on the card it began on was a click with an unsteady hand.
    if (wasDrag && event.pointerType !== 'touch' && !isOut && slot === null && inRaised[reached(event).card ?? -1]?.id === from.id) return pick(from.id)
    const isTap = !wasDrag && Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) <= WOBBLE
    tapped.current = isTap && !from.isTwice ? { id: from.id, at: performance.now(), clientX: event.clientX, clientY: event.clientY } : null
    if (isTap && from.isTwice) {
      // The first tap may have put it down already. Then there is nothing left to do.
      if (cards.some((card) => card.id === from.id) && !onTwice?.(from.id)) pick(from.id)
    } else if (isTap && from.canPick) pick(from.id)
    if (performance.now() < quietUntil.current) return
    // With the finger gone nothing is being looked at, so every number shows again.
    if (event.pointerType === 'touch') change({ ...live.current, hot: null })
    else track(event)
  })
  const onCancel = useEffectEvent(() => {
    letGo()
    change({ ...live.current, hot: null })
  })
  useEffect(() => () => window.clearTimeout(holding.current), [])

  /** A card held at the end of a long hand: the hand moves along under it. */
  const scrollOn = useEffectEvent((by: number) => {
    const next = Math.max(0, Math.min(high.cards.before + by, shown.length - high.cards.count))
    if (!held || !dragging.current || next === high.cards.before) return
    const slot = by > 0 ? high.cards.count : 0
    // The line stays at the end, so letting go puts the card there.
    const place = shown.findIndex((card) => card.id === held.id) - next
    dragging.current.slot = slot === place || slot === place + 1 ? null : slot
    setOffset(next)
    setHeld({ ...held, slot: dragging.current.slot })
  })
  const end = held?.end ?? 0
  useEffect(() => {
    if (end === 0) return
    const timer = window.setInterval(() => scrollOn(end), SCROLL)
    return () => window.clearInterval(timer)
  }, [end])

  const onLeave = useEffectEvent((event: PointerEvent) => {
    if (event.pointerType !== 'touch' && !dragging.current) change(LOW)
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
    const { left, top } = placeButton(high.size, screen.shape, reach, button, screen)
    const width = `calc(${size.button.size} * var(--u))`
    return { left: `calc(${left} * var(--u))`, top: `calc(${top} * var(--u))`, width, height: width }
  }

  const slot = state.raised ? (held?.slot ?? null) : null
  const glow = slot === null ? null : placeGlow(high, slot)

  return (
    <div
      ref={box}
      className={`fan-area ${state.raised || visible.length === 0 ? 'raised' : ''}`}
      style={{ '--fan-card': high.size.card } as CSSProperties}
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
            const { tall } = outline(card)
            const isHeld = held?.id === card.id
            const hot = state.raised && state.hot === index && !held
            const place = placeCard(size, fan, index, { picked: card.picked, tall, hot, raised: state.raised }, screen.width)
            // The cards on either side of the line part a little. A dragged card sinks into the fan.
            const x = place.x + (slot === null ? 0 : fan.gap * (index < slot ? -PART : PART))
            const down = place.down - (isHeld ? size.card * 0.1 : 0)
            // Every card is drawn at its raised size and shrunk at rest, so it only ever moves and scales.
            const grown = place.scale * (size.card / high.size.card)
            const transform = `translate(calc(${x.toFixed(3)} * var(--u)), calc(${down.toFixed(3)} * var(--u))) rotate(${place.angle.toFixed(4)}rad) scale(${+grown.toFixed(4)})`
            return (
              <button
                key={card.id}
                className={`fan-card ${tall ? 'tall' : ''} ${isHeld ? 'held' : ''} ${card.isMuted ? 'muted' : ''} ${card.isComing ? 'coming' : ''}`}
                data-place={index}
                data-card={card.id}
                aria-label={card.name}
                aria-pressed={card.picked}
                tabIndex={index === stopAt ? 0 : -1}
                style={{ transform, zIndex: hot ? 99 : index }}
                onClick={(event) => {
                  // Clicks from a mouse or finger were already handled by where they landed.
                  if (event.detail === 0) pick(card.id)
                }}
                onKeyDown={(event) => onKey(event, index)}
                onFocus={(event) => {
                  setStop(index)
                  byKeyboard.current = event.currentTarget.matches(':focus-visible')
                  if (byKeyboard.current) change({ raised: true, hot: index })
                }}
              >
                <Card item={card.item} game={game} decorative />
                {!!card.chip && <b className={`chip ${card.chip > 0 ? 'gain' : 'loss'}`}>{card.chip > 0 ? `+${card.chip}` : card.chip}</b>}
                {over?.(card.id)}
              </button>
            )
          })}
      </div>
      {glow && (
        <i
          className="fan-glow"
          style={{
            height: `calc(${glow.height.toFixed(3)} * var(--u))`,
            transform: `translate(calc(${glow.x.toFixed(3)} * var(--u)), calc(${glow.down.toFixed(3)} * var(--u))) rotate(${glow.angle.toFixed(4)}rad) translateX(calc(${glow.along.toFixed(3)} * var(--u)))`,
          }}
        />
      )}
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
