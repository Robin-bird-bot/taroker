import type { FocusEvent, MouseEvent, PointerEvent } from 'react'
import type { ThemeText } from '../../data'
import type { RitualInPlay } from './rituals'
import type { SkyInfo } from './words'

/** What a small thing on the table opens a window for: a Ritual in play, the rounds somebody won, or one of the themes. */
export type LookedAt = { held: RitualInPlay } | { won: SkyInfo[] } | { theme: ThemeText }
export type OnLook = (at: LookedAt | null, element: HTMLElement, isTap: boolean) => void

/** Shows the window while a mouse or the keyboard is on something, or after a tap. */
export const lookedAt = (at: LookedAt, onLook: OnLook) => ({
  onPointerEnter: (event: PointerEvent<HTMLElement>) => event.pointerType === 'mouse' && onLook(at, event.currentTarget, false),
  onPointerLeave: (event: PointerEvent<HTMLElement>) => event.pointerType === 'mouse' && onLook(null, event.currentTarget, false),
  onFocus: (event: FocusEvent<HTMLElement>) => event.currentTarget.matches(':focus-visible') && onLook(at, event.currentTarget, false),
  onBlur: (event: FocusEvent<HTMLElement>) => onLook(null, event.currentTarget, false),
  onClick: (event: MouseEvent<HTMLElement>) => onLook(at, event.currentTarget, true),
})
