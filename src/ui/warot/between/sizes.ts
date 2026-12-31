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
 * There are `tarots` Tarots, `spare` perks beside them, and `options` cards to choose from. While there is something to choose everything is
 * smaller. After that your Tarots and slots grow into the free room.
 */
export function sizesFor(shape: Shape, tarots: number, options: number, spare: number): Sizes {
  const isEmpty = tarots + spare === 0
  const isFew = tarots <= 2
  const isMany = tarots > 3
  const five = options > 3
  switch (shape) {
    case 'computer':
      if (options) return { place: 26, tarot: 12, slot: 9.4, perk: 10.6, option: isEmpty ? (five ? 21 : 24) : five ? 15.4 : 16.6 }
      return isMany ? { place: 28, tarot: 14.6, slot: 10, perk: 12, option: 0 } : { place: 37, tarot: 16.6, slot: 12.4, perk: 12, option: 0 }
    case 'sideways':
      if (options) return { place: 15.6, tarot: 8.6, slot: 6.2, perk: 6, option: isEmpty ? (five ? 14 : 14.6) : five ? 9.8 : isFew ? 12.6 : 10 }
      if (isMany) return { place: 15.4, tarot: 9.4, slot: 6.4, perk: 7.2, option: 0 }
      return (!isFew && spare > 0) || spare > 2 ? { place: 20.6, tarot: 11.4, slot: 7.6, perk: 8.2, option: 0 } : { place: 24, tarot: 12.4, slot: 8.4, perk: 8.6, option: 0 }
    case 'upright':
      if (options) return { place: isFew ? 22 : 15.6, tarot: five ? 8.6 : isFew ? 10.4 : 9.6, slot: five ? 6.8 : 7.4, perk: five ? 7.6 : 8.6, option: isEmpty ? (five ? 15 : 15.4) : five ? 11.6 : 15 }
      return isMany ? { place: 24, tarot: 10.8, slot: 7.4, perk: 8.6, option: 0 } : { place: isFew ? 24 : 15.8, tarot: isFew ? 17 : 14.4, slot: 9.6, perk: 10.6, option: 0 }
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
    /** How much higher everything is than the screen. Goes by where things belong, not by where they are: they may still be flying in. */
    const over = () => {
      const inside = [...whole.children].filter((each): each is HTMLElement => each instanceof HTMLElement && getComputedStyle(each).position !== 'absolute')
      const { paddingTop, paddingBottom } = getComputedStyle(whole)
      const last = inside[inside.length - 1]
      return last.offsetTop + last.offsetHeight - inside[0].offsetTop + parseFloat(paddingTop) + parseFloat(paddingBottom) - whole.clientHeight
    }
    const fit = () => {
      let size = 1
      cards.style.setProperty('--u', `${u}px`)
      // Smaller cards can also need fewer rows, so it takes a few looks to get it right.
      for (let looks = 0; looks < 4 && size > SMALLEST && over() > 0; looks++) {
        size = Math.max(SMALLEST, size * (1 - over() / cards.offsetHeight))
        cards.style.setProperty('--u', `${u * size}px`)
      }
    }
    fit()
    // Pictures only have a height once they are there.
    const watcher = new ResizeObserver(fit)
    watcher.observe(cards)
    return () => watcher.disconnect()
  }, [box, u, height, contents])
}
