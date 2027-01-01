import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import type { Game } from '../../data'
import { Card } from '../cards/Card'
import type { AnyCard } from '../cards/catalogue'
import { sound } from '../feel/sound'
import { updateSettings, useSettings } from '../settings'
import {
  besideFan, cardAt, FAN, follow, gapAt, LOW, onButton, PART, pastEnd, placeButton, placeCard, placeGlow, raisedSize, spread, tallness,
  type FanButton, type Fanned, type FanSize, type FanState, type Point,
} from './fanLayout'
import { isTaken, kindsAfter, type Kinds } from './keys'
import { moveTo, moveToGap } from './order'
import { taken } from './press'
import { HandIcon, RoundButton } from './RoundButton'
import { aroundRows, cardAbove, cardInRows, flat, gapInRows, glowInRows, liftOf, partInRows, placeInRow, rowAbove, rowsFor } from './rowLayout'
import type { Screen } from './screen'
import { useThumb } from './thumb'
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
  /** How often it can still be used this round, if that is more than once or has been. */
  uses?: number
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

/** A card being dragged. `at` is where the finger is that it goes along with. */
interface Dragged {
  id: string
  slot: number | null
  /** The row that gap is in, when the hand lies straight. */
  row?: number
  end: -1 | 0 | 1
  at?: Point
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
  /** Something else is going on, such as an ending, so the keys that switch parts of the hand on and off do nothing. */
  isIdle?: boolean
  /** What the round button for the special cards is called: "Tarots" or "Items". */
  specialName?: string
  /** Cards picked with a finger leave the hand, and stand in a row above it. */
  takesOut?: boolean
  /** When a finger lets go the hand sinks back down, and only the card in focus stays up. For where it covers the lanes. */
  sinks?: boolean
  /** How much higher the hand reaches than usual, in u. */
  onLift?: (lift: number) => void
  /** The fan drops as soon as a card is picked, so that the table behind it can be reached: always, or only a big one. */
  lowersOnPick?: 'always' | 'big'
  aim?: Aim
  /** Two quick taps on a card. False if they do nothing special, and then the second is a normal tap. */
  onTwice?: (id: string) => boolean
  /** What lies over a card, such as its numbers. */
  over?: (id: string) => ReactNode
  /** Another card is being looked at, or none is. For a window that says more about it. */
  onHot?: (id: string | null) => void
}

/** A press may move this many pixels and still count as a click or tap. Further, and it is a drag or a slide. */
const WOBBLE = 10
/** Two clicks are one double click when they come within this many milliseconds and pixels of each other. */
const TWICE = { time: 380, far: 20 }
/** How far up a finger slides to take a card out, in pixels at least. */
const SWIPE = 16
/** The card in focus over a hand that has sunk is at most this high, in u, so that the lanes behind it stay in sight. */
const HIGHEST_SUNK = 16.5
/** While a dragged card is held at the end of a long hand, how often the hand moves along by one card. */
const SCROLL = 260
const outline = ({ picked, item }: FanCard) => ({ picked, tall: item.kind === 'tarot' })
/** From this size on, a raised fan covers the table. After a pick it then stays down for a moment. */
const BIG = 1.15
const QUIET = 350
/** How far a wheel turns before the hand moves along by one card. */
const NOTCH = 40

/**
 * Your hand: a curved fan at the bottom of the screen that rises when it is reached for. It can also lie in straight rows.
 * Mouse: pointing raises it, a click picks a card, dragging moves one.
 * Finger: holding it down and sliding looks through the cards. The last one stays in focus. Tapping that one picks it,
 * dragging one up takes it out, and a tap elsewhere lowers the hand.
 * Keyboard: Tab to it, then the arrow keys and Enter. Shift and an arrow key moves a card. Without Tab, the keys in
 * keys.ts show and hide the two kinds of cards.
 *
 * A card dragged with the mouse stays where it is. A glowing line shows the gap it would go into.
 */
export function Fan({ game, screen, cards, state, onState, onPick, onArrange, covered, isIdle = false, specialName = '', takesOut = false, sinks = false, onLift, lowersOnPick, aim, onTwice, over, onHot }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const { fanSize: scale, straight } = useSettings()
  const { shape } = screen
  const isThumb = useThumb()
  const [offset, setOffset] = useState(0)
  const [show, setShow] = useState<Kinds>({ playing: true, special: true })
  /** The card being dragged, the gap it would go into, and whether it is held at an end of a long hand. */
  const [held, setHeld] = useState<Dragged | null>(null)
  const bothKinds = cards.some((card) => card.special) && cards.some((card) => !card.special)
  /** With only one kind there are no buttons to bring it back with, so it always shows. */
  const isShown = (card: FanCard) => !bothKinds || (card.special ? show.special : show.playing)
  /** Taken out of the hand by a finger, into the row above it. */
  const isAbove = (card: FanCard) => isThumb && takesOut && card.picked

  const above = cards.filter(isAbove)
  const shown = cards.filter((card) => isShown(card) && !isAbove(card))
  const fanned = (from: FanSize): Fanned => {
    const fan = spread(from, shown.length, offset)
    return { size: from, cards: fan, shown: shown.slice(fan.before, fan.before + fan.count).map(outline) }
  }
  // At rest, and raised. The player can make the raised one bigger.
  const usual = raisedSize(shape, scale)
  const rows = straight ? rowsFor(shape, scale, shown.map(outline), screen.height) : null
  const low = fanned(rows ? flat(FAN[shape]) : FAN[shape])
  const high = fanned(rows ? aroundRows(shape, rows) : usual)
  const isUp = state.raised && !state.sunk
  const isInRows = rows !== null && isUp
  const { size, cards: fan } = isUp || (state.raised && !rows) ? high : low
  const visible = shown.slice(fan.before, fan.before + fan.count)
  const inRaised = shown.slice(high.cards.before, high.cards.before + high.cards.count)
  // The whole hand decides where the round buttons go, so they stay put when part of it is switched off.
  const reach = rows ? rows.half : spread(high.size, cards.length).half
  const lift = !isUp ? 0 : rows ? liftOf(shape, rows.high) : shape === 'upright' ? usual.button.top - FAN[shape].button.top : usual.raised - FAN[shape].raised
  const rowUp = rowAbove(shape, above.length, isUp, isUp ? high.size.raised : FAN[shape].raised, lift)
  const tellLift = useEffectEvent(() => onLift?.(lift))
  useEffect(() => tellLift(), [lift])

  const hotId = state.raised && state.hot !== null && !held ? (visible[state.hot]?.id ?? null) : null
  const tellHot = useEffectEvent(() => onHot?.(hotId))
  useEffect(() => tellHot(), [hotId])

  const kinds = [
    { id: 'playing', name: 'Playing cards', side: -1 as const, back: 'playing' as const },
    { id: 'special', name: specialName, side: 1 as const, back: 'tarots' as const },
  ] as const
  const buttons: FanButton[] = [
    ...(bothKinds ? kinds.map(({ id, side }) => ({ id, side, row: 0 })) : []),
    ...(cards.length > 0 ? [{ id: 'layout', side: -1 as const, row: specialName ? 2 : 0 }] : []),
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
  const cardUnder = (now: FanState, point: Point) => (rows ? cardInRows(low, rows, now, point) : cardAt(low, high, now, point))
  const reached = (event: Pointer): { card: number | null; beside: boolean } => {
    const point = pointAt(event)
    const now = live.current
    if (now.sunk && now.hot !== null) {
      if (isOnHot(point)) return { card: now.hot, beside: false }
      return { card: rows ? cardInRows(low, rows, LOW, point) : cardAt(high, high, LOW, point), beside: false }
    }
    if (now.raised && onButton(high.size, shape, reach, buttons, point, screen.width)) return { card: null, beside: true }
    return { card: cardUnder(now, point), beside: besideFan(high.size, shape, reach, buttons, point, screen.width) }
  }
  /** On the card in focus, as large as it is drawn. A finger taps what it sees, though a neighbour rests under it. */
  const isOnHot = (point: Point) => {
    const { hot, raised } = live.current
    const card = raised && hot !== null ? inRaised[hot] : undefined
    if (!card) return false
    const { x, down, scale: grown } = placeOf(hot!, true)
    return Math.abs(point.x - x) <= (size.card * grown) / 2 && point.y >= -down && point.y <= size.card * tallness(outline(card)) * grown - down
  }
  /** Where a card in the hand goes, and how large. */
  const placeOf = (index: number, hot: boolean) => {
    const card = outline(visible[index])
    const place = isInRows ? placeInRow(rows, shape, index, { ...card, hot }, screen) : placeCard(size, fan, index, { ...card, hot, raised: isUp }, screen.width)
    return state.sunk && hot ? { ...place, scale: Math.min(place.scale, HIGHEST_SUNK / (size.card * tallness(card))) } : place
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

  /** A press that began on a card. `canPick` is false once it moves, and for a finger that brings a card into focus. */
  const press = useRef<(Pointer & { id: string; canPick: boolean; isTwice?: boolean; isAbove?: boolean }) | null>(null)
  /** The last click on a card, and when. */
  const tapped = useRef<(Pointer & { id: string; at: number }) | null>(null)
  /** While dragging: whether an arrow points from the card at the table, or it goes along with the finger, and the gap it would go into. */
  const dragging = useRef<{ isOut: boolean; isFree: boolean; isBack: boolean; slot: number | null } | null>(null)
  const swallow = useRef(false)
  const turned = useRef(0)

  const ids = cards.filter((card) => !card.isComing).map((card) => card.id)
  const grab = (isFree = false) => {
    const from = press.current
    if (!from || !ids.includes(from.id)) return
    dragging.current = { isOut: false, isFree, isBack: false, slot: null }
    setHeld({ id: from.id, slot: null, end: 0 })
    change({ raised: true, hot: null })
  }
  /** Whether a card is taken out over the table. It takes a little more to leave the hand than to stay out. */
  const isOver = ({ y }: Point, wasOut: boolean) => {
    const from = press.current!
    if (from.isAbove) return y > rowUp.low + (wasOut ? 0 : rowUp.card * 1.65 + 1)
    if (wasOut) return y > low.size.rest + 2.5
    return y > high.size.raised + 1 || (isThumb && sinks) || (!rows && y > high.size.raised - 2 && y - pointAt(from).y > low.size.out)
  }
  const drag = (event: Pointer) => {
    const from = press.current!
    const now = dragging.current!
    const point = pointAt(event)
    if (aim?.can(from.id)) {
      const isOut = isOver(point, now.isOut)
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
    // A card that goes along with the finger is taken out as soon as it is above the hand.
    const isGone = now.isFree && point.y > high.size.raised - 0.6
    const { slot: gap, row } = (isGone ? null : rows ? gapInRows(rows, point) : { slot: gapAt(high, point), row: 0 }) ?? { slot: null, row: 0 }
    const place = inRaised.findIndex((card) => card.id === from.id)
    now.isBack = gap !== null
    // There is no line where letting go would change nothing.
    now.slot = place >= 0 && (gap === place || gap === place + 1) ? null : gap
    setHeld({ id: from.id, slot: now.slot, row, end: gap === null ? 0 : pastEnd(high.cards, point.x), ...(now.isFree && { at: point }) })
  }
  /** Ends a press, and says whether it was a drag. */
  const letGo = () => {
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
    if (now.isOut) return aim?.drop(id, event)
    if (now.slot !== null) {
      const own = (card: FanCard) => !card.isComing
      const last = inRaised.findLast(own)
      if (last) onArrange(moveToGap(ids, id, inRaised.slice(now.slot).find(own)?.id ?? null, last.id))
    }
    // Back in the hand it is no longer picked. Above it, it is.
    if (now.isFree && now.isBack === cards.some((card) => card.id === id && card.picked)) onPick(id)
  }

  // ---------- A finger ----------

  const fingerDown = (event: PointerEvent) => {
    const hold = (id: string, canPick: boolean, isAbove = false) => {
      swallow.current = true
      taken.add(event)
      press.current = { id, clientX: event.clientX, clientY: event.clientY, canPick, isAbove }
    }
    const taps = cardAbove(rowUp, above.map(outline), pointAt(event))
    if (taps !== null) return hold(above[taps].id, true, true)
    const { card, beside } = live.current.focus && isOnHot(pointAt(event)) ? { card: live.current.hot, beside: false } : reached(event)
    if (card === null) return beside ? undefined : change(LOW)
    const { id, isComing } = inRaised[card]
    const wasInFocus = live.current.raised && live.current.focus === id
    change({ raised: true, hot: card, focus: id })
    hold(id, wasInFocus && !isComing)
  }
  const fingerMove = (event: PointerEvent) => {
    const from = press.current
    if (!from) return
    if (dragging.current) return drag(event)
    if (Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) > WOBBLE) from.canPick = false
    if (from.isAbove) {
      if (from.canPick) return
      grab(true)
      return drag(event)
    }
    // Out over the top of the hand: the card in focus comes along.
    const { y } = pointAt(event)
    const start = pointAt(from).y
    const top = sinks ? start + 6 : Math.max(high.size.raised + 1, start + 3)
    if (y > top && from.clientY - event.clientY > SWIPE) {
      const id = live.current.focus
      if (!id || !ids.includes(id)) return
      from.id = id
      grab(takesOut)
      return drag(event)
    }
    const { card } = reached(event)
    if (card !== null && card !== live.current.hot) change({ raised: true, hot: card, focus: inRaised[card].id })
  }
  const fingerUp = (event: PointerEvent) => {
    const from = press.current!
    drop(event)
    if (letGo()) return
    if (sinks && live.current.hot !== null) change({ ...live.current, sunk: true })
    if (!from.canPick || Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) > WOBBLE) return
    pick(from.id)
    if (takesOut && !from.isAbove) change({ raised: true, hot: null })
  }

  // ---------- A mouse ----------

  const onMove = useEffectEvent((event: PointerEvent) => {
    if (event.pointerType === 'touch') return event.isPrimary ? fingerMove(event) : undefined
    // The button was let go somewhere the page could not see.
    if (press.current && event.buttons === 0) letGo()
    const from = press.current
    if (from && !dragging.current && Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) > WOBBLE) {
      from.canPick = false
      tapped.current = null
      grab()
    }
    if (dragging.current) drag(event)
    else if (!covered) track(event)
  })
  const onDown = useEffectEvent((event: PointerEvent) => {
    if (!event.isPrimary) return
    swallow.current = false
    letGo()
    if (covered || event.button !== 0) return
    if (event.target instanceof Element && event.target.closest('button:not(.fan-card)')) return
    if (event.pointerType === 'touch') return fingerDown(event)
    const last = tapped.current
    if (onTwice && last && performance.now() - last.at < TWICE.time && Math.hypot(event.clientX - last.clientX, event.clientY - last.clientY) < TWICE.far) {
      // It belongs to the card of the first click, whatever has come under the mouse since: its neighbour, or a lane.
      swallow.current = true
      taken.add(event)
      press.current = { id: last.id, clientX: event.clientX, clientY: event.clientY, canPick: true, isTwice: true }
      return
    }
    const card = track(event)
    if (card === null) return
    swallow.current = true
    taken.add(event)
    press.current = { id: visible[card].id, clientX: event.clientX, clientY: event.clientY, canPick: true }
  })
  const onUp = useEffectEvent((event: PointerEvent) => {
    const from = press.current
    if (!from || !event.isPrimary) return
    if (event.pointerType === 'touch') return fingerUp(event)
    const { isOut = false, slot = null } = dragging.current ?? {}
    drop(event)
    const wasDrag = letGo()
    // A drag that ends on the card it began on was a click with an unsteady hand.
    if (wasDrag && !isOut && slot === null && inRaised[reached(event).card ?? -1]?.id === from.id) return pick(from.id)
    const isClick = !wasDrag && Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) <= WOBBLE
    tapped.current = isClick && !from.isTwice ? { id: from.id, at: performance.now(), clientX: event.clientX, clientY: event.clientY } : null
    if (isClick && from.isTwice) {
      // The first click may have put it down already. Then there is nothing left to do.
      if (cards.some((card) => card.id === from.id) && !onTwice?.(from.id)) pick(from.id)
    } else if (isClick && from.canPick) pick(from.id)
    if (performance.now() >= quietUntil.current) track(event)
  })
  /** The phone took the finger away, for a swipe from the edge of the screen. Nothing is dropped. */
  const onCancel = useEffectEvent(() => {
    letGo()
    if (live.current.raised) change(sinks && live.current.hot !== null ? { ...live.current, sunk: true } : { ...live.current })
  })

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

  const switchTo = (next: Kinds) => {
    // Switching a part off also puts its picked cards back.
    for (const card of cards) if (card.picked && !(card.special ? next.special : next.playing)) onPick(card.id)
    sound.flick(0.9)
    setShow(next)
    setOffset(0)
  }
  const onSwitch = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (covered || isIdle || held || !bothKinds || isTaken(event)) return
    const next = kindsAfter(event.key, show)
    if (!next) return
    event.preventDefault()
    switchTo(next)
    if (live.current.raised) change({ raised: true, hot: null })
  })

  const onLeave = useEffectEvent((event: PointerEvent) => {
    if (event.pointerType !== 'touch' && !dragging.current) change(LOW)
  })
  /** A button that was clicked does not keep the keys to itself. */
  const freeKeys = () => {
    const focused = document.activeElement
    if (focused instanceof HTMLElement && focused.matches('button, input[type="range"]') && box.current?.closest('.table')?.contains(focused)) focused.blur()
  }
  /** A press on the fan must not also open a hand on the table behind it. */
  const onClick = useEffectEvent((event: MouseEvent) => {
    if (event.detail > 0) window.setTimeout(freeKeys)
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
    const key = (event: globalThis.KeyboardEvent) => onSwitch(event)
    const names = Object.keys(on) as (keyof typeof on)[]
    names.forEach((name) => window.addEventListener(name, on[name]))
    page.addEventListener('pointerleave', leave)
    window.addEventListener('click', click, true)
    window.addEventListener('wheel', wheel, { passive: true })
    window.addEventListener('keydown', key)
    return () => {
      names.forEach((name) => window.removeEventListener(name, on[name]))
      page.removeEventListener('pointerleave', leave)
      window.removeEventListener('click', click, true)
      window.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', key)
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
    switchTo({ ...show, [kind]: !show[kind] })
    change({ raised: true, hot: null })
  }

  const round = (id: string): CSSProperties | undefined => {
    const button = buttons.find((other) => other.id === id)
    if (!button) return undefined
    const { left, top } = placeButton(high.size, screen.shape, reach, button, screen)
    const width = `calc(${size.button.size} * var(--u))`
    return { left: `calc(${left} * var(--u))`, top: `calc(${top} * var(--u))`, width, height: width }
  }

  const slot = isUp ? (held?.slot ?? null) : null
  const heldRow = held?.row ?? 0
  const glow = slot === null ? null : rows ? glowInRows(rows, slot, heldRow) : placeGlow(high, slot)
  /** Every card is drawn at its raised size and shrunk at rest, so it only ever moves and scales. */
  const put = (x: number, down: number, angle: number, card: number) =>
    `translate(calc(${x.toFixed(3)} * var(--u)), calc(${down.toFixed(3)} * var(--u))) rotate(${angle.toFixed(4)}rad) scale(${+(card / usual.card).toFixed(4)})`
  const drawn = [
    ...visible.map((card, index) => {
      const isHeld = held?.id === card.id
      const hot = state.raised && state.hot === index && !held
      const place = placeOf(index, hot)
      // The cards on either side of the line part a little. A dragged card sinks into the hand.
      const part = slot === null ? 0 : rows ? partInRows(rows, index, slot, heldRow) : fan.gap * (index < slot ? -PART : PART)
      return { card, index, isHeld, zIndex: hot ? 99 : index, transform: put(place.x + part, place.down - (isHeld ? size.card * 0.1 : 0), place.angle, size.card * place.scale) }
    }),
    ...above.map((card, k) => ({ card, index: null, isHeld: held?.id === card.id, zIndex: 120 + k, transform: put(rowUp.x[k], -rowUp.low, 0, rowUp.card) })),
  ]

  return (
    <div
      ref={box}
      className={`fan-area ${isUp || (visible.length === 0 && cards.length > 0) ? 'raised' : ''} ${held?.at ? 'hauling' : ''}`}
      style={{ '--fan-card': usual.card } as CSSProperties}
      onBlur={(event) => {
        if (byKeyboard.current && !event.currentTarget.contains(event.relatedTarget)) change(LOW)
      }}
      // A long press or a drag would otherwise bring up the browser's own menu, or drag the picture.
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
    >
      <div role="group" aria-label="Your hand">
        {/* Drawn in a fixed order, so sorting the hand slides the cards instead of rebuilding them. */}
        {drawn
          .sort((a, b) => (a.card.id < b.card.id ? -1 : 1))
          .map(({ card, index, isHeld, zIndex, transform }) => {
            const { tall } = outline(card)
            const isFree = isHeld && held?.at !== undefined
            const states = { tall, held: isHeld && !isFree, free: isFree, above: index === null, muted: card.isMuted, coming: card.isComing }
            return (
              <button
                key={card.id}
                className={`fan-card ${Object.entries(states).flatMap(([name, on]) => (on ? [name] : [])).join(' ')}`}
                data-place={index ?? undefined}
                data-card={card.id}
                aria-label={card.name}
                aria-pressed={card.picked}
                tabIndex={index === null || index === stopAt ? 0 : -1}
                style={isFree ? { transform: put(held.at!.x, 1 - held.at!.y, 0, rowUp.card * 1.3), zIndex: 140 } : { transform, zIndex }}
                onClick={(event) => {
                  // Clicks from a mouse or finger were already handled by where they landed.
                  if (event.detail === 0) pick(card.id)
                }}
                onKeyDown={(event) => index !== null && onKey(event, index)}
                onFocus={(event) => {
                  if (index === null) return
                  setStop(index)
                  byKeyboard.current = event.currentTarget.matches(':focus-visible')
                  if (byKeyboard.current) change({ raised: true, hot: index })
                }}
              >
                <Card item={card.item} game={game} decorative />
                {!!card.chip && <b className={`chip ${card.chip > 0 ? 'gain' : 'loss'}`}>{card.chip > 0 ? `+${card.chip}` : card.chip}</b>}
                {card.uses !== undefined && <b className="chip turns-left">x{card.uses}</b>}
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
          <RoundButton key={id} style={round(id)} name={name} pressed={show[id]} onClick={() => toggle(id)}>
            <Card item={{ kind: 'back', id: 'back', of: back }} game={game} decorative />
          </RoundButton>
        ))}
      {cards.length > 0 && (
        <RoundButton
          style={round('layout')}
          name={straight ? 'Hold the cards in a fan' : 'Lay the cards straight'}
          onClick={() => {
            sound.riffle(3)
            setOffset(0)
            updateSettings({ straight: !straight })
            change({ raised: true, hot: null })
          }}
        >
          <HandIcon kind={straight ? 'fan' : 'straight'} />
        </RoundButton>
      )}
      {fan.before > 0 && (
        <RoundButton style={round('before')} name={`${fan.before} more cards to the left`} onClick={() => slide(-3)}>
          <span>&lt;{fan.before}</span>
        </RoundButton>
      )}
      {fan.after > 0 && (
        <RoundButton style={round('after')} name={`${fan.after} more cards to the right`} onClick={() => slide(3)}>
          <span>{fan.after}&gt;</span>
        </RoundButton>
      )}
    </div>
  )
}
