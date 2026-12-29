import type { FocusEvent, MouseEvent, PointerEvent } from 'react'
import type { ThemeText } from '../../data'
import type { BurdenLine } from './burdens'
import type { RitualInPlay } from './rituals'
import type { SkyInfo } from './words'

/** What something on the table opens a window for: a Ritual in play, the rounds somebody won, one of the themes, or what is wrong with a card or a player. */
export type LookedAt = { held: RitualInPlay } | { won: SkyInfo[] } | { theme: ThemeText } | { why: BurdenLine[] }
export type OnLook = (at: LookedAt | null, element: HTMLElement, isTap: boolean) => void

/** Shows the window while a mouse or the keyboard is on something, or after a tap. */
export const lookedAt = (at: LookedAt, onLook: OnLook) => ({
  onPointerEnter: (event: PointerEvent<HTMLElement>) => event.pointerType === 'mouse' && onLook(at, event.currentTarget, false),
  onPointerLeave: (event: PointerEvent<HTMLElement>) => event.pointerType === 'mouse' && onLook(null, event.currentTarget, false),
  onFocus: (event: FocusEvent<HTMLElement>) => event.currentTarget.matches(':focus-visible') && onLook(at, event.currentTarget, false),
  onBlur: (event: FocusEvent<HTMLElement>) => onLook(null, event.currentTarget, false),
  onClick: (event: MouseEvent<HTMLElement>) => onLook(at, event.currentTarget, true),
})

/** How long a finger rests on something before it says more, in milliseconds. */
export const HOLD = 380
/**
 * The same for something inside a button: a click still belongs to that button. A mouse shows the window, and so does
 * a finger that is held on it for a moment.
 */
export function held(at: LookedAt, onLook: OnLook) {
  let timer = 0
  const off = () => window.clearTimeout(timer)
  return {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => event.pointerType === 'mouse' && onLook(at, event.currentTarget, false),
    onPointerLeave: (event: PointerEvent<HTMLElement>) => (off(), event.pointerType === 'mouse' && onLook(null, event.currentTarget, false)),
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      const { currentTarget: element, pointerType } = event
      off()
      if (pointerType !== 'touch') return
      timer = window.setTimeout(() => {
        onLook(at, element, false)
        // The finger is let go somewhere. That is no tap on the button.
        const swallow = (click: Event) => (click.stopPropagation(), click.preventDefault())
        window.addEventListener('click', swallow, { capture: true, once: true })
        window.addEventListener('pointerup', () => (onLook(null, element, false), window.setTimeout(() => window.removeEventListener('click', swallow, true), 60)), { once: true })
      }, HOLD)
    },
    onPointerUp: off,
    onPointerCancel: off,
  }
}
