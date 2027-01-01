import { useEffect, useEffectEvent, useRef } from 'react'
import { sound } from '../feel/sound'
import './turn-timer.css'

interface Props {
  /** How long each turn is. */
  seconds: number
  /** What the time is for: another turn is another word, and starts the clock again. Null when it is not your turn. */
  turn: string | null
  /** What is left of the first turn it shows, in milliseconds, if that was running already. */
  left?: number | null
  /** It stands still while anything on the table moves. */
  runs: boolean
  /** The box it stands right above, or at the lower edge of. */
  at: string
  isInside?: boolean
  /** It is only there for this many seconds at the end. */
  last?: number
  onOut: () => void
}
const EVERY = 100
/** From here the seconds are shown, and from there it gets loud. */
const COUNTED = 10
const LOW = 5
const NOTE = 1800

/** A thin bar that runs empty while it is your turn. */
export function TurnTimer({ seconds, turn, left: rest = null, runs, at, isInside = false, last = seconds, onOut }: Props) {
  const bar = useRef<HTMLDivElement>(null)
  const first = useRef(rest)
  const clock = useRef({ turn: null as string | null, left: 0, last: 0, ticked: 0, outAt: -Infinity })

  const tick = useEffectEvent(() => {
    const element = bar.current!
    const now = clock.current
    const time = performance.now()
    if (turn !== now.turn) {
      Object.assign(now, { turn, left: (turn !== null && first.current) || seconds * 1000, ticked: LOW + 1 })
      if (turn !== null) first.current = null
    }
    else if (runs) now.left -= time - now.last
    now.last = time
    const table = element.parentElement!
    const box = table.querySelector(at)?.getBoundingClientRect()
    const isNoted = time - now.outAt < NOTE
    element.hidden = !box || (turn === null ? !isNoted : now.left > last * 1000 && !isNoted)
    if (!box || element.hidden) return
    const { left, top } = table.getBoundingClientRect()
    Object.assign(element.style, { left: `${box.left - left}px`, top: `${isInside ? box.bottom - top : Math.max(box.top - top, box.height * 0.1)}px`, width: `${box.width}px` })
    const seen = Math.max(0, Math.ceil(now.left / 1000))
    const isLow = seen <= LOW
    element.classList.toggle('low', isLow)
    element.classList.toggle('out', isNoted)
    const [line, count] = element.children as unknown as [HTMLElement, HTMLElement]
    line.style.width = `${Math.max(0, now.left / last / 10)}%`
    count.textContent = isNoted ? 'Time ran out' : seen <= COUNTED ? `${seen}` : ''
    if (turn === null || !runs) return
    if (isLow && seen < now.ticked && seen > 0) {
      now.ticked = seen
      sound.tick(12 - seen)
    }
    if (now.left > 0) return
    // Whatever comes next, a question or another hand, gets time of its own.
    now.turn = null
    now.outAt = time
    onOut()
  })
  useEffect(() => {
    clock.current.last = performance.now()
    tick()
    const timer = window.setInterval(() => tick(), EVERY)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div ref={bar} className={`turn-timer ${isInside ? 'inside' : ''}`} role="timer" aria-label={`${seconds} seconds`} hidden>
      <i />
      <b />
    </div>
  )
}
