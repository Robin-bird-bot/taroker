import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { skipDone, STOPPED } from '../feel/run'

/**
 * Plays what happened between two views of a game. The rules have already finished the move: `to` is how things
 * now stand. `set` puts something else on the table on the way there, such as two cards turned face up.
 * It may give back a view to leave on the table instead of `to`, until the next thing happens.
 */
export type Play<View> = (from: View, to: View, set: (view: View) => void) => Promise<View | void>

/**
 * What the table shows, which can lag a little behind the game while something is being played out.
 * `busy` is true until the table has caught up. A show that is cut short simply ends on the newest view.
 * `before` is how a table that has just been set up looks at first, if that is not the newest view.
 */
export function useShow<View>(latest: View, play: Play<View>, before?: () => View | null): { view: View; busy: boolean } {
  /** What is on the table, and the newest view it has caught up with. */
  const [shown, setShown] = useState(() => {
    const first = before?.() ?? latest
    return { view: first, upTo: first }
  })
  const queue = useRef<View[]>([])
  const last = useRef(shown.upTo)
  const running = useRef(false)
  const alive = useRef(true)

  const show = useCallback((view: View, upTo?: View) => {
    if (alive.current) flushSync(() => setShown((now) => ({ view, upTo: upTo ?? now.upTo })))
  }, [])
  const run = useEffectEvent(async () => {
    if (running.current) return
    running.current = true
    let from = shown.view
    // React must finish drawing before anything here can put a new view on the table.
    await Promise.resolve()
    while (alive.current && queue.current.length > 0) {
      const to = queue.current.shift()!
      let rest: View | void = undefined
      try {
        rest = await play(from, to, show)
      } catch (error) {
        // Cut short, by leaving or by a new game.
        if (error !== STOPPED) console.error(error)
      }
      skipDone()
      from = rest ?? to
      show(from, to)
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

  return { view: shown.view, busy: shown.upTo !== latest }
}
