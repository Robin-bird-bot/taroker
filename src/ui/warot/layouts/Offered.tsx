import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react'
import { cardName } from '../../cards/catalogue'
import { Card } from '../../cards/Card'
import { later, level, move } from '../../feel/run'
import type { Screen } from '../../table/screen'
import type { TableData } from '../tableData'

/** How wide these cards are, in u. */
const WIDTHS = { computer: 13, sideways: 8.6, upright: 11.5 }
/** From the middle of one card to the middle of the next, in cards. */
const APART = 1.3

interface OfferedProps {
  offer: NonNullable<TableData['offer']>
  screen: Screen
  /** The middle of the table, in u from the top. */
  middle: number
  onPick: (id: string) => void
}

/** Two cards fly up in front of the table, and you pick one of them: Intel. Arrow keys go from one to the other. */
export function Offered({ offer: { title, cards }, screen, middle, onPick }: OfferedProps) {
  const row = useRef<HTMLDivElement>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const buttons = () => [...(row.current?.querySelectorAll('button') ?? [])]

  useEffect(() => {
    // Keys go here now, and not to what lies behind it.
    row.current?.focus({ preventScroll: true })
    if (!level()) return
    buttons().forEach((card, i) => {
      const far = window.innerHeight - card.getBoundingClientRect().top
      const from = [{ translate: `0 ${far}px`, rotate: `${i ? -9 : 9}deg` }, { translate: '0 0', rotate: '0deg' }]
      move(card, from, 300, { delay: i * 60, easing: 'cubic-bezier(.2, .8, .35, 1)', fill: 'backwards' })
    })
  }, [])

  const pick = (id: string) => {
    if (picked !== null) return
    setPicked(id)
    if (!level()) return onPick(id)
    buttons().forEach((card, i) => move(card, [{ opacity: 1, scale: '1' }, { opacity: 0, scale: cards[i].id === id ? '1.25' : '0.8' }], 200, { fill: 'forwards', easing: 'steps(5)' }))
    later(200, () => onPick(id))
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!step) return
    event.preventDefault()
    event.stopImmediatePropagation()
    const all = buttons()
    const at = all.findIndex((card) => card === document.activeElement)
    all[at < 0 ? (step > 0 ? 0 : all.length - 1) : Math.max(0, Math.min(all.length - 1, at + step))].focus()
  })
  useEffect(() => {
    const press = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', press, true)
    return () => window.removeEventListener('keydown', press, true)
  }, [])

  const wide = WIDTHS[screen.shape]
  return (
    <div className="offered">
      <div ref={row} className="offered-row" role="group" aria-label={title} tabIndex={-1} style={{ top: `calc(${middle} * var(--u))`, gap: `calc(${wide * (APART - 1)} * var(--u))` }}>
        {cards.map(({ id, item }) => (
          <button key={id} style={{ '--card-w': `calc(${wide} * var(--u))`, width: 'var(--card-w)' } as CSSProperties} data-offer={id} aria-label={cardName(item)} onClick={() => pick(id)}>
            <Card item={item} game="warot" decorative />
          </button>
        ))}
      </div>
    </div>
  )
}
