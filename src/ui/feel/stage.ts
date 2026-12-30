import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { Screen, Shape } from '../table/screen'
import { onStop, settle, stopShows } from './run'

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

onStop(() => settle(stage.element))

/** A browser's own bars sliding away change the size this little. It is not worth ending a show for. */
const NUDGE = 0.03

/** For the element that holds the whole table. Turning the phone or leaving ends every effect. */
export function useStage(table: RefObject<HTMLElement | null>, { u, shape }: Screen) {
  const last = useRef({ u, shape })
  useLayoutEffect(() => {
    if (shape !== last.current.shape || Math.abs(u / last.current.u - 1) > NUDGE) {
      last.current = { u, shape }
      stopShows()
    }
    Object.assign(stage, { element: table.current, u, shape })
  }, [table, u, shape])
  useLayoutEffect(() => {
    const own = table.current
    return () => {
      // The next table may be there already, before this one is gone.
      if (stage.element !== own) return
      stage.element = null
      stopShows()
    }
  }, [table])
}

export type Spot = [x: number, y: number]
/** The middle of something on screen, in pixels. */
export function middle(element: Element): Spot {
  const { left, top, width, height } = element.getBoundingClientRect()
  return [left + width / 2, top + height / 2]
}

/** Finds something on the table. */
export const find = (selector: string) => stage.element?.querySelector<HTMLElement>(selector) ?? null
