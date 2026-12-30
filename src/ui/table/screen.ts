import { useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from 'react'

/*
 * Every table has one layout per screen shape, sized from one unit, `u`.
 * In stylesheets, `--u` is that unit and `--f` is the same for text, which never gets too small to read.
 */

export type Shape = 'computer' | 'sideways' | 'upright'

/** The size each layout is drawn at, in u, and how much larger than u its text is. */
export const SHAPES: Record<Shape, { width: number; height: number; text: number }> = {
  computer: { width: 144, height: 90, text: 1 },
  sideways: { width: 108, height: 50, text: 1.12 },
  upright: { width: 52, height: 86, text: 1.1 },
}
const SMALLEST_TEXT = 6.6

export interface Screen {
  shape: Shape
  /** One unit, in pixels. */
  u: number
  /** One unit of text, in pixels. */
  f: number
  /** The table's size in u. Width is always the layout's own; height grows on a tall screen. */
  width: number
  height: number
  /** How wide the whole screen is, in u. */
  full: number
}

export function screenFor(width: number, height: number): Screen {
  const shape: Shape = width < height ? 'upright' : height < 560 ? 'sideways' : 'computer'
  const size = SHAPES[shape]
  const u = Math.min(width / size.width, height / size.height)
  return { shape, u, f: Math.max(u * size.text, SMALLEST_TEXT), width: size.width, height: height / u, full: width / u }
}

const onResize = (listener: () => void) => {
  window.addEventListener('resize', listener)
  return () => window.removeEventListener('resize', listener)
}
/** The shape of the whole window, for screens that are not a table. */
export const useScreenShape = (): Shape =>
  useSyncExternalStore(onResize, () => screenFor(window.innerWidth, window.innerHeight).shape, () => 'computer')

/** Measures the element it is given, again whenever that changes, such as when a phone is turned. */
export function useScreen(): [RefObject<HTMLDivElement | null>, Screen | null] {
  const box = useRef<HTMLDivElement>(null)
  const [screen, setScreen] = useState<Screen | null>(null)
  useLayoutEffect(() => {
    const element = box.current!
    const measure = () => {
      const { clientWidth, clientHeight } = element
      if (clientWidth > 0 && clientHeight > 0) setScreen(screenFor(clientWidth, clientHeight))
    }
    measure()
    const watcher = new ResizeObserver(measure)
    watcher.observe(element)
    return () => watcher.disconnect()
  }, [])
  return [box, screen]
}

/** For the element that holds the whole table. */
export const screenStyle = ({ u, f, width }: Screen) =>
  ({ '--u': `${u}px`, '--f': `${f}px`, width: `${width * u}px` }) as CSSProperties
