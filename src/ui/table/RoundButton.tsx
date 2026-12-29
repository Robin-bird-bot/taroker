import type { CSSProperties, ReactNode } from 'react'

/** A round button at an end of the hand, drawn in pixels. */
export function RoundButton({ name, style, pressed, onClick, children }: { name: string; style?: CSSProperties; pressed?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button className="round" style={style} aria-label={name} title={name} aria-pressed={pressed} onClick={onClick}>
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true">
        <path className="disc-edge" d={EDGE} />
        <path className="disc-middle" d={MIDDLE} />
      </svg>
      {children}
    </button>
  )
}

/** A circle made of 20 x 20 pixels, drawn as one bar per row. */
const ROWS = Array.from({ length: 20 }, (_, y) => {
  const across = (radius: number) => {
    const cells = Array.from({ length: 20 }, (_, x) => x).filter((x) => Math.hypot(x - 9.5, y - 9.5) < radius)
    return cells.length > 0 ? `M${cells[0]} ${y}h${cells.length}v1.02h-${cells.length}z` : ''
  }
  return { edge: across(9.9), middle: across(8.4) }
})
const EDGE = ROWS.map((row) => row.edge).join('')
const MIDDLE = ROWS.map((row) => row.middle).join('')

const HANDS = {
  fan: ['...##...', '..####..', '.#.##.#.', '##.##.##', '##.##.##', '.#.##.#.', '...##...', '........'],
  straight: ['........', '##.##.##', '##.##.##', '##.##.##', '##.##.##', '##.##.##', '##.##.##', '........'],
}
/** A little picture of a hand held in a fan, or laid out straight. */
export function HandIcon({ kind }: { kind: keyof typeof HANDS }) {
  const path = HANDS[kind].flatMap((row, y) => [...row].flatMap((cell, x) => (cell === '#' ? [`M${x} ${y}h1.02v1.02h-1.02z`] : []))).join('')
  return (
    <svg className="hand-icon" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
      <path d={path} />
    </svg>
  )
}
