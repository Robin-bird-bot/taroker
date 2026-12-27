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

const MOST_PIPS = 5

/**
 * Small symbols for how many turns of a kind are left: a card for each hand, a cross for each discard turn.
 * Cards can change those numbers. Past five there is one symbol and a number.
 */
export function Pips({ left, of, shape, label }: { left: number; of: number; shape: 'cards' | 'crosses'; label: string }) {
  const count = Math.max(left, of)
  const isMany = count > MOST_PIPS
  return (
    <span className={`pips ${shape}`} role="img" aria-label={`${left} ${label} left`}>
      {Array.from({ length: isMany ? 1 : count }, (_, i) => (
        <i key={i} className={i < left ? 'on' : ''} />
      ))}
      {isMany && <b>{left}</b>}
    </span>
  )
}
