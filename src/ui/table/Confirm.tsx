import type { Screen } from './screen'

const SIZE = { computer: [16, 5.2], sideways: [14, 4.8], upright: [15, 5.2] } as const

/** The button that settles where a card goes that was put there with a finger. `x` is its middle and `y` its top, in u. */
export function Confirm({ x, y, screen, onClick }: { x: number; y: number; screen: Screen; onClick: () => void }) {
  const [width, height] = SIZE[screen.shape]
  const left = Math.max(0.6, Math.min(screen.width - width - 0.6, x - width / 2))
  const top = Math.max(0.6, Math.min(screen.height - height - 0.6, y))
  return (
    <button className="tb go named confirm" style={{ left: `calc(${left} * var(--u))`, top: `calc(${top} * var(--u))`, width: `calc(${width} * var(--u))`, height: `calc(${height} * var(--u))` }} onClick={onClick}>
      Confirm
    </button>
  )
}
