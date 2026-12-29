import { useState, type CSSProperties } from 'react'
import { Card } from '../../cards/Card'
import { screenStyle, type Screen, type Shape } from '../../table/screen'
import { Veil } from '../../table/Veil'
import type { TableHand } from '../tableData'
import { OnCard } from './Burdens'
import './taroker-table.css'

/** The widest a card gets, in u. */
const CARD: Record<Shape, number> = { computer: 15, sideways: 10.5, upright: 16 }

/** How many cards go in a row. Sideways, the list of points needs the other half of the screen. */
function perRow(shape: Shape, cards: number): number {
  if (shape === 'sideways') return cards === 4 ? 2 : Math.min(cards, 3)
  return shape === 'upright' && cards > 5 ? 4 : cards
}

/** One played hand up close, over the table, with what every card scored. */
export function OpenHand({ hand, color, screen, onClose }: { hand: TableHand; color: string; screen: Screen; onClose: () => void }) {
  const [marked, setMarked] = useState<number | null>(null)
  const mark = (card: number) => setMarked(marked === card ? null : card)

  const cards: ((typeof hand.cards)[number])[] = [...hand.cards, ...hand.extras]
  const row = perRow(screen.shape, cards.length)
  const width = Math.min(CARD[screen.shape], (screen.width - 4 - (row - 1)) / row)
  return (
    <Veil label={hand.name} onClose={onClose} className={screen.shape} style={{ ...screenStyle(screen), '--c': color } as CSSProperties}>
      <div className="open-cards" style={{ '--card-w': `calc(${width.toFixed(3)} * var(--u))`, gridTemplateColumns: `repeat(${row}, auto)` } as CSSProperties}>
        {cards.map(({ id, item, name, look }, i) => (
          <button key={id} className={i < hand.cards.length ? '' : item.kind === 'tarot' ? 'extra' : `under ${hand.extras[i - hand.cards.length].isUnder}`} data-inside aria-label={name} aria-pressed={marked === i} onClick={() => mark(i)}>
            <Card item={item} game="taroker" showText={false} decorative />
            <OnCard look={look} />
          </button>
        ))}
      </div>
      <div className="box lines" data-inside>
        <table>
          <caption>{hand.name}</caption>
          <tbody>
            {hand.lines.map(({ label, detail, points, card }, i) => (
              <tr key={i} className={card !== null && card === marked ? 'marked' : ''} onClick={card === null ? undefined : () => mark(card)}>
                <td>{label}</td>
                <td className={points ? '' : 'long'} colSpan={points ? 1 : 2}>
                  {detail}
                </td>
                {points && <td>{points}</td>}
              </tr>
            ))}
            <tr className="total">
              <td colSpan={2}>Total</td>
              <td>{hand.total}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Veil>
  )
}
