import { useEffect } from 'react'

/** Keeps a phone's screen lit during a game with others, where the browser allows it. A dark screen would cut the connection. */
export function useStayAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    let isOver = false
    // The browser lets go of it whenever the page is out of view, so it is asked for again afterwards.
    const hold = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (isOver) void lock.release()
      } catch {
        // Not possible here, or not while the battery is low.
      }
    }
    void hold()
    document.addEventListener('visibilitychange', hold)
    // Some browsers only allow it after the first touch.
    document.addEventListener('pointerup', hold)
    return () => {
      isOver = true
      document.removeEventListener('visibilitychange', hold)
      document.removeEventListener('pointerup', hold)
      void lock?.release()
    }
  }, [])
}
