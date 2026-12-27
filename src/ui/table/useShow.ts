import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

/**
 * Plays what happened between two views of a game. The rules have already finished the move: `to` is how things
 * now stand. `set` puts something else on the table on the way there, such as two cards turned face up.
 */
export type Play<View> = (from: View, to: View, set: (view: View) => void) => Promise<void>

/**
 * What the table shows, which can lag a little behind the game while something is being played out.
 * `busy` is true until the table has caught up. A show that is cut short simply ends on the newest view.
 */
export function useShow<View>(latest: View, play: Play<View>): { view: View; busy: boolean } {
  const [shown, setShown] = useState(latest)
  const queue = useRef<View[]>([])
  const last = useRef(latest)
  const running = useRef(false)
  const alive = useRef(true)

  const show = useCallback((view: View) => {
    if (alive.current) flushSync(() => setShown(view))
  }, [])
  const run = useEffectEvent(async () => {
    if (running.current) return
    running.current = true
    let from = shown
    // React must finish drawing before anything here can put a new view on the table.
    await Promise.resolve()
    while (queue.current.length > 0) {
      const to = queue.current.shift()!
      try {
        await play(from, to, show)
      } catch (error) {
        // Cut short, by leaving or by a new game.
        if (error !== STOPPED) console.error(error)
      }
      show(to)
      from = to
    }
    running.current = false
  })

  useEffect(() => {
    if (latest === last.current) return
    last.current = latest
    queue.current.push(latest)
    void run()
  }, [latest])
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  return { view: shown, busy: shown !== latest }
}

/** What a wait throws when its show has been stopped. */
export const STOPPED = Symbol('stopped')
