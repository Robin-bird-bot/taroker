import { useLayoutEffect, type RefObject } from 'react'
import type { Screen, Shape } from '../../table/screen'

/** How wide everything on the perk screen is, in u. */
export interface Sizes {
  /** A Tarot with its slots, the Tarot itself, and one slot. */
  place: number
  tarot: number
  slot: number
  /** A perk that is not on a Tarot. */
  perk: number
  /** A card to choose. */
  option: number
}
/** Between two slots of a Tarot. */
export const SLOT_GAP = 1.1

/**
 * There are `tarots` Tarots, and `options` cards to choose from. While there is something to choose everything is
 * smaller. After that your Tarots and slots grow into the free room.
 */
export function sizesFor(shape: Shape, tarots: number, options: number, isEmpty: boolean): Sizes {
  const isFew = tarots <= 2
  const isMany = tarots > 3
  const five = options > 3
  switch (shape) {
    case 'computer':
      if (options) return { place: 26, tarot: 12, slot: 9.4, perk: 10.6, option: isEmpty ? (five ? 21 : 24) : five ? 15.4 : 16.6 }
      return isMany ? { place: 31, tarot: 15, slot: 10.5, perk: 12, option: 0 } : { place: 37, tarot: 16.6, slot: 12.4, perk: 12, option: 0 }
    case 'sideways':
      if (options) return { place: 15.6, tarot: 8.6, slot: 6.2, perk: 6, option: isEmpty ? (five ? 14 : 14.6) : five ? 9.8 : 12.6 }
      return isMany ? { place: 20, tarot: 10.6, slot: 7, perk: 8, option: 0 } : { place: 24, tarot: 12.4, slot: 8.4, perk: 8.6, option: 0 }
    case 'upright':
      if (options) return { place: isFew ? 22 : 15.6, tarot: isFew ? 10.4 : 9.6, slot: 7.4, perk: 8.6, option: isEmpty ? (five ? 15 : 15.4) : five ? 12.4 : 15 }
      return isMany ? { place: 24, tarot: 12, slot: 8.4, perk: 9, option: 0 } : { place: isFew ? 24 : 15.8, tarot: isFew ? 17 : 14.4, slot: 9.6, perk: 10.6, option: 0 }
  }
}
/** Three slots share the room of their Tarot. */
export const slotWidth = ({ place, slot }: Sizes, slots: number) => Math.min(slot, (place - SLOT_GAP * (slots - 1)) / slots)

/** Even on the smallest phone it does not get smaller than this. After that the screen scrolls. */
const SMALLEST = 0.55
/** On a short screen the cards get smaller until everything fits, with the words and buttons below them. */
export function useFit(box: RefObject<HTMLElement | null>, { u, height }: Screen, contents: string) {
  useLayoutEffect(() => {
    const cards = box.current
    const whole = cards?.parentElement
    if (!cards || !whole) return
    const fit = () => {
      cards.style.setProperty('--u', `${u}px`)
      const over = whole.scrollHeight - whole.clientHeight
      if (over > 0) cards.style.setProperty('--u', `${u * Math.max(SMALLEST, 1 - over / cards.offsetHeight)}px`)
    }
    fit()
    // Pictures only have a height once they are there.
    const watcher = new ResizeObserver(fit)
    watcher.observe(cards)
    return () => watcher.disconnect()
  }, [box, u, height, contents])
}
