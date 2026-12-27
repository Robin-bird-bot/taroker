import { useLayoutEffect, type RefObject } from 'react'
import type { Screen, Shape } from '../table/screen'

/*
 * Effects are drawn over whichever table is on screen. This is the little they need to know about it.
 * Nothing in this folder knows any rules: it is told what already happened.
 */
export const stage = {
  /** The table's own element. Null when no game is on screen. */
  element: null as HTMLElement | null,
  /** One unit, in pixels. */
  u: 10,
  shape: 'computer' as Shape,
}

/** For the element that holds the whole table. */
export function useStage(table: RefObject<HTMLElement | null>, { u, shape }: Screen) {
  useLayoutEffect(() => {
    Object.assign(stage, { element: table.current, u, shape })
    return () => {
      stage.element = null
    }
  }, [table, u, shape])
}

export type Spot = [x: number, y: number]
/** The middle of something on screen, in pixels. */
export function middle(element: Element): Spot {
  const { left, top, width, height } = element.getBoundingClientRect()
  return [left + width / 2, top + height / 2]
}

export const wantsStillness = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
