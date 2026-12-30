import { useState, type CSSProperties } from 'react'
import { Card } from '../../cards/Card'
import { sound } from '../../feel/sound'
import type { Screen, Shape } from '../../table/screen'
import type { Other } from '../pieces/Doing'
import type { StepInfo } from '../tableData'
import { Caption, Overlay } from './Overlay'

/** How wide a card is, in u: a few of them, a pile, and a big pile. */
const WIDE: Record<Shape, [few: number, many: number, most: number]> = { computer: [17, 9.4, 9.4], sideways: [13, 7, 5.9], upright: [14, 8.4, 7.4] }

interface Props {
  step: Extract<StepInfo, { type: 'cards' }>
  screen: Screen
  onTake: (id: string | null) => void
  onMenu: () => void
  others?: Other[]
}

/** Pick one playing card: from your discard pile, or from the top of the other deck. */
export function CardsScreen({ step: { title, button, canSkip, cards }, screen, onTake, onMenu, others }: Props) {
  const [raised, setRaised] = useState<string | null>(null)
  const wide = WIDE[screen.shape][cards.length < 6 ? 0 : cards.length < 25 ? 1 : 2]
  return (
    <Overlay label={title} screen={screen} className="cards-screen" onMenu={onMenu} others={others}>
      <h2>{title}</h2>
      <div className="options" style={{ '--wide': wide } as CSSProperties}>
        {cards.map(({ id, item, name }) => (
          <button
            key={id}
            className={`option ${raised === id ? 'on' : ''}`}
            aria-label={name}
            aria-pressed={raised === id}
            onClick={() => {
              sound.pick(raised === id ? 1 : 3)
              setRaised(raised === id ? null : id)
            }}
          >
            <div>
              <Card item={item} game="warot" decorative />
            </div>
          </button>
        ))}
      </div>
      <Caption title={cards.find(({ id }) => id === raised)?.name} />
      <div className="overlay-buttons">
        <button className="tb go named" disabled={raised === null} onClick={() => onTake(raised)}>
          {button}
        </button>
        {canSkip && (
          <button
            className="tb named"
            onClick={() => {
              sound.drop()
              onTake(null)
            }}
          >
            Skip
          </button>
        )}
      </div>
    </Overlay>
  )
}
