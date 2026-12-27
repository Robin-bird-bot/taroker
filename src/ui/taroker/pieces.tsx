import { WINS_NEEDED } from '../../games/taroker/rules'

/** One diamond per round needed, filled in for each round won. */
export function Wins({ count }: { count: number }) {
  return (
    <span className="wins" role="img" aria-label={`${count} rounds won`}>
      {Array.from({ length: WINS_NEEDED }, (_, i) => (
        <i key={i} className={i < count ? 'on' : ''} />
      ))}
    </span>
  )
}

/** Small symbols for how many hands or discards are left: a card for each hand, a cross for each discard. */
export function Pips({ left, of, shape, label }: { left: number; of: number; shape: 'cards' | 'crosses'; label: string }) {
  return (
    <span className={`pips ${shape}`} role="img" aria-label={`${left} ${label} left`}>
      {Array.from({ length: of }, (_, i) => (
        <i key={i} className={i < left ? 'on' : ''} />
      ))}
    </span>
  )
}
