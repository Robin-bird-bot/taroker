import { useState, type CSSProperties } from 'react'
import { Card } from '../../cards/Card'
import { sound } from '../../feel/sound'
import type { Screen } from '../../table/screen'
import type { TableChoice } from '../tableData'
import { TurningCircle } from '../effects/TurningCircle'
import { rowsFor } from './columns'

const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`

/** Cards a Tarot is asking about, in the middle over the darkened table. The game waits here, also after a reload. */
export function Choice({ choice, screen, ready, onAnswer }: { choice: TableChoice; screen: Screen; ready: boolean; onAnswer: (ids: string[]) => void }) {
  const [out, setOut] = useState<string[]>([])
  const { cards, pick } = choice
  const rows = rowsFor(screen, cards.length, choice.perRow)
  const click = (id: string) => {
    if (pick === 'one') {
      sound.pick(3)
      return onAnswer([id])
    }
    const isOut = out.includes(id)
    if (isOut) sound.pick(2)
    else sound.drop()
    setOut(isOut ? out.filter((other) => other !== id) : [...out, id])
  }
  return (
    <div className="choice" role="group" aria-label={choice.label}>
      {choice.tarot === 'high-priestess' && <TurningCircle />}
      {cards.map(({ id, item, name }, i) => (
        <button
          key={id}
          className="choice-card"
          data-choice={id}
          disabled={!ready}
          aria-label={name}
          aria-pressed={pick === 'any' ? out.includes(id) : undefined}
          style={{ '--card-w': u(rows.card), left: u(rows.at[i].x - rows.card / 2), top: u(rows.at[i].y - rows.card * 0.7) } as CSSProperties}
          onPointerEnter={() => sound.riffle(i)}
          onClick={() => click(id)}
        >
          <Card item={item} game="taroker" decorative />
        </button>
      ))}
      {pick === 'any' && (
        <button
          className="tb gold named done"
          disabled={!ready}
          style={{ top: u(rows.bottom + 2.2) }}
          onClick={() => {
            sound.pick(4)
            onAnswer(out)
          }}
        >
          Done
        </button>
      )}
    </div>
  )
}
