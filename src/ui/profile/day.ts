import { useEffect, useState } from 'react'
import { dayOfWeek } from '../../profile/days'

/** Days since 1 January 1970, by the clock of this device. A new one begins at midnight here. */
export const today = (now = Date.now()) => Math.floor((now - new Date(now).getTimezoneOffset() * 60_000) / 864e5)

const toMidnight = (now: number): string => {
  const left = Math.ceil((new Date(now).setHours(24, 0, 0, 0) - now) / 60_000)
  return left >= 60 ? `${Math.floor(left / 60)} h ${left % 60} min` : `${left} min`
}
/** How long it is until Sunday: in days, and on a Saturday in hours. */
export function toSunday(now: number): string {
  const days = 7 - dayOfWeek(today(now))
  return days === 1 ? toMidnight(now) : `${days} days`
}
function useNow(): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(timer)
  }, [])
  return now
}
/** How long it is until midnight on this device. */
export const useTimeToMidnight = () => toMidnight(useNow())
export const useTimeToSunday = () => toSunday(useNow())
