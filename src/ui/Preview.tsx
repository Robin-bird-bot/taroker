import { useEffect, useRef } from 'react'
import type { Game } from '../data'
import { Card } from './cards/Card'
import { cardName, type AnyCard } from './cards/catalogue'
import { CardDetails } from './CardDetails'

interface Props {
  item: AnyCard
  game: Game
  /** Such as "3 / 23". */
  place: string
  onPrevious: () => void
  onNext: () => void
  onClose: () => void
}

/** How far a finger must travel sideways to count as a swipe. */
const SWIPE = 50

/** One card up close: whole picture on the left, name and full text on the right. */
export function Preview({ item, game, place, onPrevious, onNext, onClose }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => box.current?.focus(), [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      else if (event.key === 'ArrowLeft') onPrevious()
      else if (event.key === 'ArrowRight') onNext()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div
      ref={box}
      className="preview"
      role="dialog"
      aria-modal="true"
      aria-label={cardName(item)}
      tabIndex={-1}
      onPointerDown={(event) => {
        start.current = event.pointerType === 'mouse' ? null : { x: event.clientX, y: event.clientY }
      }}
      onPointerCancel={() => (start.current = null)}
      onPointerUp={(event) => {
        if (!start.current) return
        const across = event.clientX - start.current.x
        const down = event.clientY - start.current.y
        start.current = null
        if (Math.abs(across) < SWIPE || Math.abs(across) < Math.abs(down) * 1.5) return
        if (across < 0) onNext()
        else onPrevious()
      }}
    >
      <div className="preview-card">
        <Card item={item} game={game} showText={false} />
      </div>
      <div className="preview-side">
        <div className="preview-text">
          <CardDetails item={item} game={game} />
        </div>
        <div className="row">
          <button className="btn" onClick={onPrevious}>
            <span aria-hidden="true">&lt; </span>Previous
          </button>
          <span className="place">{place}</span>
          <button className="btn" onClick={onNext}>
            Next<span aria-hidden="true"> &gt;</span>
          </button>
          <button className="btn btn-main preview-close" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
