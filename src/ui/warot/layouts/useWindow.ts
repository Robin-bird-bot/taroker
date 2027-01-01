import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react'
import type { TarotInfo } from '../info'
import type { ItemInfo } from '../itemData'
import type { Side, TableCard, TableData, UseInfo } from '../tableData'
import { itemAt } from './Signs'

/** What a window is about, and what it is beside. */
export interface Told {
  key: string
  beside: HTMLElement
  isInHand: boolean
  tarot?: { info: TarotInfo; side: Side; use?: UseInfo }
  card?: TableCard
  /** A plan, a banner, or the Battlefield. */
  item?: ItemInfo
}
type Pointed = { item: string } | { tarot: { side: Side; place: number } } | { lane: string } | { hand: string }

/** How often it looks at what is under the mouse, in milliseconds. A card has to be pointed at for two looks. */
const LOOK = 110
/** How long a finger rests on a card to read about it. */
const HOLD = 380
const WOBBLE = 9

/**
 * The window that says what a Tarot does, or everything that changes a card. A mouse only has to point at it.
 * On touch, a card is held, and a Tarot is tapped.
 */
export function useWindow(table: RefObject<HTMLElement | null>, data: TableData, isOff: boolean) {
  const [told, setTold] = useState<Told | null>(null)
  const mouse = useRef<{ x: number; y: number } | null>(null)
  /** Kept open by a finger, until the next touch. */
  const pinned = useRef<Pointed | null>(null)
  const waiting = useRef<string | null>(null)
  const find = (selector: string) => table.current?.querySelector<HTMLElement>(selector) ?? null

  const under = (x: number, y: number): Pointed | null => {
    const element = document.elementFromPoint(x, y)
    if (!element || !table.current?.contains(element)) return null
    const item = element.closest<HTMLElement>('[data-item]')
    if (item) return { item: item.dataset.item! }
    const tarot = element.closest<HTMLElement>('[data-shelf]')
    if (tarot) {
      const [side, place] = tarot.dataset.shelf!.split('-')
      return { tarot: { side: side as Side, place: Number(place) } }
    }
    // The card that is raised to be looked at covers its neighbours.
    const card = element.closest<HTMLElement>('.fan-card')
    if (card) return { hand: card.dataset.card! }
    const lane = element.closest<HTMLElement>('.lane')
    return lane ? { lane: lane.dataset.key! } : null
  }

  const describe = (at: Pointed): Told | null => {
    if ('item' in at) {
      const item = itemAt(data, at.item)
      const beside = find(`[data-item="${at.item}"]`)
      return item && beside ? { key: ['item', at.item, item.title, item.more].join('|'), beside, isInHand: false, item } : null
    }
    if ('tarot' in at) {
      const { side, place } = at.tarot
      const info = data.players[side].tarots[place]
      const beside = find(`[data-shelf="${side}-${place}"]`)
      if (!info || !beside) return null
      const use = side === 'you' && pinned.current ? data.uses.find(({ id }) => id === info.id) : undefined
      const perks = info.slots.map(({ perk }) => perk && `${perk.key} ${perk.ranks.join()}`)
      return { key: ['tarot', side, info.id, ...perks, use && (use.reason ?? 'ready')].join('|'), beside, isInHand: false, tarot: { info, side, use } }
    }
    const inHand = 'hand' in at
    const lane = inHand ? null : [...data.lanes, data.extra].find((each) => each && `${each.side}-${each.lane}` === at.lane)
    const card = inHand ? data.hand.find(({ id }) => id === at.hand)?.card : lane?.card
    const beside = find(inHand ? `[data-card="${CSS.escape(at.hand)}"]` : `[data-key="${at.lane}"]`)
    if (!card || !beside || card.why.length === 0 || (data.isBusy && lane?.side !== 'them')) return null
    return { key: [inHand ? at.hand : at.lane, card.name, ...card.why.map(({ name, attack, defense }) => [name, attack, defense])].join('|'), beside, isInHand: inHand, card }
  }

  const look = useEffectEvent(() => {
    // A finger that holds a card without moving wants to read about it. Once it moves, it is dragging.
    const isDragging = !pinned.current && !!find('.fan-card.held')
    const isBusy = isOff || isDragging || !!data.step
    const at = isBusy ? null : (pinned.current ?? (mouse.current && under(mouse.current.x, mouse.current.y)))
    const found = at && describe(at)
    if (!found) pinned.current = null
    const key = found?.key ?? null
    if (key === (told?.key ?? null)) return void (waiting.current = null)
    if (told) setTold(null)
    if (found && (pinned.current || found.tarot || found.item || waiting.current === key)) {
      waiting.current = null
      setTold(found)
    } else waiting.current = key
  })

  const pin = (at: Pointed | null) => {
    pinned.current = at
    if (!at) setTold(null)
  }
  const isPinned = (side: Side, place: number) => {
    const at = pinned.current
    return !!at && 'tarot' in at && at.tarot.side === side && at.tarot.place === place
  }

  const onDown = useEffectEvent((event: PointerEvent, press: { timer: number; x: number; y: number }) => {
    window.clearTimeout(press.timer)
    const target = event.target instanceof Element ? event.target : null
    if (event.pointerType !== 'touch' || target?.closest('.window')) return
    if (!target?.closest('[data-shelf], [data-item]')) pinned.current = null
    rest(event, press)
  })
  /** Begins to wait for a finger to rest on a card. */
  const rest = (event: PointerEvent, press: { timer: number; x: number; y: number }) => {
    const { clientX: x, clientY: y } = event
    const at = isOff ? null : under(x, y)
    if (!at || 'tarot' in at) return
    Object.assign(press, { x, y })
    press.timer = window.setTimeout(() => {
      // Looked up again: sliding through the hand, another card may have come into focus here.
      const now = under(x, y)
      if (now && describe(now)) pinned.current = now
    }, HOLD)
  }
  const onSlide = useEffectEvent((event: PointerEvent, press: { timer: number; x: number; y: number }) => {
    window.clearTimeout(press.timer)
    if (event.pointerType !== 'touch') return
    if (find('.fan-card.held')) return pin(null)
    if (event.target instanceof Element && event.target.closest('.fan-card')) {
      pin(null)
      rest(event, press)
    }
  })
  useEffect(() => {
    const press = { timer: 0, x: 0, y: 0 }
    const timer = window.setInterval(() => look(), LOOK)
    const follow = (event: PointerEvent) => void (mouse.current = event.pointerType === 'touch' ? null : { x: event.clientX, y: event.clientY })
    const down = (event: PointerEvent) => {
      follow(event)
      onDown(event, press)
    }
    const up = () => window.clearTimeout(press.timer)
    const move = (event: PointerEvent) => {
      follow(event)
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > WOBBLE) onSlide(event, press)
    }
    const leave = () => void (mouse.current = null)
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.clearInterval(timer)
      up()
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [])

  return { told, pin, isPinned }
}
