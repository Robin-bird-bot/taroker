import type { ReactNode } from 'react'
import './table.css'

/**
 * A large square frame for a player's picture. The picture is passed in, so that a tarot character can take
 * its place later, change, or show a different expression. Until then it is a silhouette.
 */
export function Portrait({ children = <Silhouette /> }: { children?: ReactNode }) {
  return (
    <div className="portrait" aria-hidden="true">
      {children}
    </div>
  )
}

const FACE = [
  '............',
  '....####....',
  '...######...',
  '...######...',
  '...######...',
  '....####....',
  '.....##.....',
  '..########..',
  '.##########.',
  '############',
  '############',
  '############',
]

/** A plain figure in the player's colour. */
export function Silhouette() {
  const rows = FACE.map((row, y) => {
    const start = row.indexOf('#')
    const wide = row.lastIndexOf('#') - start + 1
    return start < 0 ? '' : `M${start} ${y}h${wide}v1.02h-${wide}z`
  })
  return (
    <svg viewBox="0 0 12 12" shapeRendering="crispEdges">
      <path fill="currentColor" d={rows.join('')} />
    </svg>
  )
}
