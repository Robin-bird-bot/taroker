import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { hurry, skipDone, skipShow, STOPPED } from '../feel/run'

/** With more than this waiting, the table jumps to how things stand now. */
const FAR = 3

/**
 * Plays what happened between two views of a game. The rules have already finished the move: `to` is how things
 * now stand. `set` puts something else on the table on the way there, such as two cards turned face up.
 * It may give back a view to leave on the table instead of `to`, until the next thing happens.
 */
export type Play<View> = (from: View, to: View, set: (view: View) => void) => Promise<View | void>

/**
 * What the table shows, which can lag a little behind the game while something is being played out.
 * `busy` is true until the table has caught up. A show that is cut short simply ends on the newest view.
 * `before` is how a table that has just been set up looks at first, if that is not the newest view, and `isNothing`
 * whether there is nothing to show between two views. What comes at an `isStop` is never jumped over.
 */
export function useShow<View>(latest: View, play: Play<View>, { before, isNothing, isStop }: { before?: () => View | null; isNothing?: (from: View, to: View) => boolean; isStop?: (from: View, to: View) => boolean } = {}): { view: View; busy: boolean } {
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
      // In a room others can be faster than what is shown here. A little behind, it goes faster. Far behind, it jumps.
      const waiting = queue.current
      if (waiting.length > FAR) {
        const stop = isStop ? waiting.findIndex((to, i) => isStop(waiting[i - 1] ?? from, to)) : -1
        if (stop !== 0) {
          const next = stop < 0 ? waiting.length : stop
          from = waiting[next - 1]
          queue.current = waiting.slice(next)
          show(from, from)
          continue
        }
      }
      const to = queue.current.shift()!
      hurry(queue.current.length > 0)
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
    hurry(false)
    running.current = false
  })

  useEffect(() => {
    if (latest === last.current) return
    last.current = latest
    const waiting = queue.current.at(-1)
    if (waiting && isNothing?.(waiting, latest)) queue.current.pop()
    queue.current.push(latest)
    if (running.current && queue.current.length > FAR) skipShow()
    else if (running.current && waiting) hurry(true)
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
