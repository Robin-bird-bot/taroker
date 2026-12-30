import { useEffect } from 'react'
import { hasShown, type OnTable } from '../online'

/** Tells the room that everything up to here has been shown. */
export function Shown({ sight, isBusy }: { sight: OnTable['sight']; isBusy: boolean }) {
  useEffect(() => {
    if (!isBusy) hasShown(sight.number)
  }, [sight, isBusy])
  return null
}
