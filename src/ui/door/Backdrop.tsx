import { useEffect, useLayoutEffect, useRef } from 'react'
import type { Game } from '../../data'
import type { Shape } from '../table/screen'
import { lineFor, MIDDLE, paintWorlds, type World } from './worlds'
import '../feel/front.css'

/*
 * The painted sky behind the first screen, the menus and every window of them. It is one picture for all of them, so it goes
 * on while they change. Whoever lies over it says so with `useBackdrop`, and steers it.
 */

let world: World | null = null
let users = 0
let canvases: HTMLCanvasElement[] = []
const showCanvases = () => canvases.forEach((canvas) => void (canvas.hidden = users === 0))

/** Where the ring behind a character is, and the edge of the table, in parts of the height. */
export const SPOTS: Record<Shape, { base: number; ringAt: number; ringSize: number }> = {
  computer: { base: 0.735, ringAt: 0.485, ringSize: 0.35 },
  sideways: { base: 0.76, ringAt: 0.49, ringSize: 0.36 },
  upright: { base: 0.5, ringAt: 0.335, ringSize: 0.2 },
}

/** Behind everything: the first screen's characters are between its two canvases. */
export function Backdrop() {
  const [back, front] = [useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null)]
  useLayoutEffect(() => {
    canvases = [back.current!, front.current!]
    showCanvases()
    world = paintWorlds(back.current!, front.current!, MIDDLE, () => users > 0)
    return () => {
      world?.stop()
      world = null
    }
  }, [])
  return (
    <>
      <canvas ref={back} className="world" aria-hidden="true" />
      <canvas ref={front} className="world near" aria-hidden="true" />
    </>
  )
}

/** Shows the picture for as long as this is on screen. `steer` is called at once and whenever `about` has changed. */
export function useBackdrop(steer: (world: World) => void, about: unknown) {
  useLayoutEffect(() => {
    users++
    showCanvases()
    return () => {
      users--
      showCanvases()
    }
  }, [])
  useLayoutEffect(() => {
    if (world) steer(world)
    // Only for what it is about.
  }, [about])
}
export const theWorld = () => world

/** Behind a window: the whole sky of its game, or both of them while nobody knows which game it is. */
export const behindWindow = (game: Game | null, hasRing: boolean) => (now: World) => {
  void now.go('line', game ? lineFor(game) : MIDDLE, 480)
  void now.go('base', 1, 300)
  now.set({ ring: game && hasRing ? 1 : 0 })
}

/** The space behind Warot's table. */
export function EmberSpace() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const space = paintWorlds(canvas.current!, null, lineFor('warot'))
    return () => space.stop()
  }, [])
  return <canvas ref={canvas} className="world embers" aria-hidden="true" />
}
