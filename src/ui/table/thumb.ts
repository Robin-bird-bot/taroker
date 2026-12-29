import { useSyncExternalStore } from 'react'

/*
 * Whether the game is being played with a finger or with a mouse. Whatever touched the screen last decides, whatever
 * the size of the screen. A pen changes nothing.
 */

const listeners = new Set<() => void>()
let isThumb = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

/** For code that is not a component. */
export const thumb = () => isThumb

if (typeof window !== 'undefined')
  window.addEventListener(
    'pointerdown',
    ({ pointerType }) => {
      if (pointerType === 'pen' || isThumb === (pointerType === 'touch')) return
      isThumb = !isThumb
      listeners.forEach((listener) => listener())
    },
    true,
  )

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useThumb = () => useSyncExternalStore(subscribe, thumb, () => false)
