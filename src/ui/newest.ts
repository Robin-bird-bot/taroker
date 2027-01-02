import { useEffect, useSyncExternalStore } from 'react'
import { version } from './online'

/* Whether there is a newer version of the app than the one that is open here. Somebody can leave it open for days. */

/** How often it looks at most. The page is asked for afresh, which costs next to nothing. */
const EVERY = 10 * 60_000

let isOld = false
let lookedAt = Date.now()
const listeners = new Set<() => void>()

/** The name of the main file in a page of ours, which is another one in every version. */
export const fileIn = (page: string) => page.match(/\/(index-[\w-]+)\.js/)?.[1] ?? null

async function look() {
  if (isOld || version() === '' || Date.now() - lookedAt < EVERY) return
  lookedAt = Date.now()
  try {
    const answer = await fetch(document.baseURI, { cache: 'no-store' })
    const newest = answer.ok ? fileIn(await answer.text()) : null
    if (newest === null || newest === version()) return
    isOld = true
    listeners.forEach((listener) => listener())
  } catch {
    // Offline. It looks again later.
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
/** Looks whenever a menu opens, and when somebody comes back to it after a while. Never in a game, where nobody asks for it. */
export function useIsOld(): boolean {
  useEffect(() => {
    void look()
    const onShow = () => void (document.visibilityState === 'visible' && look())
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [])
  return useSyncExternalStore(subscribe, () => isOld, () => false)
}
