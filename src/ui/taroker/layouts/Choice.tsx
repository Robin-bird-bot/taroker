import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Card } from '../../cards/Card'
import { aimOff, aimTo } from '../../feel/arrow'
import { secret, sound } from '../../feel/sound'
import type { Screen, Shape } from '../../table/screen'
import type { CardChoice, NamedCard, TableChoice } from '../choices'
import { TurningCircle } from '../effects/TurningCircle'
import { SkyCard } from '../pieces'
import type { TableActions } from '../tableData'
import type { Box } from './altarPlaces'
import { AtWork, AtWorkHead } from './AtWork'
import { besideRow, NAME_OVER, rowsFor, skiesFor, twoRows } from './columns'
import { RitualList } from './Rituals'

const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`

interface Props {
  choice: TableChoice
  screen: Screen
  ready: boolean
  onAnswer: (picks: string[]) => void
  comesTo: TableActions['comesTo']
}

/** What a Tarot or a Ritual is asking about, in the middle over the darkened table. The game waits here, also after a reload. */
export function Choice({ choice, screen, ready, onAnswer, comesTo }: Props) {
  const take = (id: string) => {
    sound.pick(3)
    onAnswer([id])
  }
  // Until its cards lie there it takes no answer, but it still keeps clicks off the table under it.
  return (
    <div className="choice" role="group" aria-label={`${choice.worker.name}: ${choice.worker.wants}`}>
      <div inert={!ready}>
        {choice.of === 'cards' && <Cards choice={choice} screen={screen} onAnswer={onAnswer} onTake={take} comesTo={comesTo} />}
        {choice.of === 'rituals' &&
          (choice.isAny ? (
            <AnyRituals choice={choice} onAnswer={onAnswer} />
          ) : (
            <div className="box panel ritual-panel">
              <AtWorkHead {...choice.worker} />
              <RitualList rituals={choice.rituals} onPick={(id) => take(`${id}`)} />
            </div>
          ))}
        {choice.of === 'skies' && <AtWork worker={choice.worker} screen={screen} avoid={() => skiesFor(screen, choice.skies.length).boxes} />}
        {choice.of === 'skies' &&
          choice.skies.map((sky, i) => {
            const { card, at } = skiesFor(screen, choice.skies.length)
            return (
              <button key={sky.id} className="choice-sky" data-choice={sky.id} style={{ width: u(card), left: u(at[i].x - card / 2), top: u(at[i].y) }} onClick={() => take(sky.id)}>
                <SkyCard sky={sky} />
              </button>
            )
          })}
      </div>
    </div>
  )
}

/** Any number of Rituals can be crossed out, also none. */
function AnyRituals({ choice, onAnswer }: { choice: Extract<TableChoice, { of: 'rituals' }>; onAnswer: (picks: string[]) => void }) {
  const [crossed, setCrossed] = useState<number[]>([])
  return (
    <div className="box panel ritual-panel any">
      <AtWorkHead {...choice.worker} />
      <RitualList
        rituals={choice.rituals}
        crossed={crossed}
        onPick={(id) => {
          const isCrossed = crossed.includes(id)
          if (isCrossed) sound.pick(2)
          else sound.drop()
          setCrossed(isCrossed ? crossed.filter((other) => other !== id) : [...crossed, id])
        }}
      />
      <button
        className="tb gold named"
        onClick={() => {
          sound.pick(4)
          onAnswer(crossed.map(String))
        }}
      >
        Done
      </button>
    </div>
  )
}

const ROW_NAMES = ['Top', 'Bottom']
/** A Tarot is taller for its width, so it is a little narrower beside playing cards. */
const NARROW = 0.88
const TALL = { playing: 1.4, back: 1.4, tarot: 1.65 }
const TALLEST = NARROW * TALL.tarot
/** The Done button, in units. */
const DONE = { wide: 16, high: 7 }

function Cards({ choice, screen, onAnswer, onTake, comesTo }: Omit<Props, 'choice' | 'ready'> & { choice: CardChoice; onTake: (id: string) => void }) {
  const { cards, pick, least, most, perRow } = choice
  /** What has been clicked so far, oldest first. */
  const [picked, setPicked] = useState<string[]>([])
  /** For `swap` and `order`: how they lie now. */
  const [order, setOrder] = useState(() => cards.map(({ id }) => id))
  const isPicked = (id: string) => picked.includes(id)

  const first = pick === 'into' ? picked[0] : undefined
  const isMoving = pick === 'swap' || pick === 'order'
  const lying = isMoving ? order : cards.map(({ id }) => id).filter((id) => id !== first)
  const rows = pick === 'swap' ? twoRows(screen, lying.length) : rowsFor(screen, lying.length, perRow)
  const aside = besideRow(screen)
  const placeOf = ({ id, item }: NamedCard): CSSProperties => {
    const wide = (id === first ? aside.card : rows.card) * (item.kind === 'tarot' ? NARROW : 1)
    const { x, y } = id === first ? aside : rows.at[lying.indexOf(id)]
    return { '--card-w': u(wide), left: u(x - wide / 2), top: u(y - (wide * TALL[item.kind]) / 2) } as CSSProperties
  }

  /** What a card is, and for cards that lie in an order, also where. */
  const placeName = ({ id, name }: NamedCard) => {
    const at = order.indexOf(id)
    if (pick === 'order') return `${name}, ${at + 1}`
    return pick === 'swap' ? `${name}, ${ROW_NAMES[at < order.length / 2 ? 0 : 1]} ${(at % (order.length / 2)) + 1}` : name
  }

  const click = (id: string) => {
    const without = picked.filter((other) => other !== id)
    if (pick === 'take') return onTake(id)
    if (pick === 'into' && picked.length === 1 && !isPicked(id)) {
      sound.pick(3)
      return onAnswer([...picked, id])
    }
    if (isMoving && picked.length === 1 && !isPicked(id)) {
      const [other] = picked
      sound.flick()
      setOrder(order.map((each) => (each === id ? other : each === other ? id : each)))
      return setPicked([])
    }
    // Picking a card is one more; crossing one out is one less.
    if (isPicked(id) === (pick === 'cross')) sound.pick(secret(picked.length + 1, 3))
    else sound.drop()
    // With as many as there can be, the first one picked makes way.
    setPicked(isPicked(id) ? without : [...picked.slice(isMoving || pick === 'into' ? 1 : Math.max(0, picked.length + 1 - most)), id])
  }

  // What the first card turns into: an arrow points from it to the others.
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!first || !box.current) return
    const { left, top } = box.current.getBoundingClientRect()
    const spot = ({ x, y }: { x: number; y: number }) => [left + x * screen.u, top + y * screen.u] as const
    aimTo([...spot(aside)], [...spot(aside.to)], choice.worker.ritual?.color ?? '#ffb42e', { small: true })
    return aimOff
  }, [first, aside, screen.u, choice.worker.ritual])

  const told = comesTo(picked)
  const wants = told?.text ?? (first && choice.next ? choice.next : choice.worker.wants)
  const isRow = pick === 'swap'
  const hasDone = pick === 'cross' || pick === 'raise' || isMoving
  const hasButtons = hasDone || pick === 'offer'
  /** Where the cards lie, with the names of the rows and the button, and where the first card goes. */
  const taken = (): Box[] => {
    const around = ({ x, y }: { x: number; y: number }, wide: number, more = 0): Box => ({ x: x - wide / 2, y: y - (wide * TALLEST) / 2 - more, wide, high: wide * TALLEST + more })
    return [
      ...rows.at.map((at, i) => around(at, rows.card, (isRow && screen.shape === 'upright') || (pick === 'order' && i === 0) ? NAME_OVER : 0)),
      ...(hasButtons ? [{ x: screen.width / 2 - DONE.wide / 2, y: rows.bottom + 2.2, ...DONE }] : []),
      ...(pick === 'into' ? [around(aside, aside.card)] : []),
    ]
  }
  return (
    <div ref={box} className={`choice-cards ${pick}`}>
      {choice.hasCircle && <TurningCircle />}
      <AtWork worker={{ ...choice.worker, wants }} screen={screen} avoid={taken} />
      {cards.map((card, i) => (
        <button
          key={card.id}
          className={`choice-card ${card.item.kind === 'back' ? 'face-down' : ''} ${card.isMuted ? 'muted' : ''}`}
          disabled={card.isMuted || pick === 'offer'}
          data-choice={card.id}
          aria-label={placeName(card)}
          aria-pressed={pick === 'take' || pick === 'offer' ? undefined : isPicked(card.id)}
          style={placeOf(card)}
          onPointerEnter={() => sound.riffle(i)}
          onClick={() => click(card.id)}
        >
          <Card item={card.item} game="taroker" decorative />
        </button>
      ))}
      {isRow &&
        ROW_NAMES.map((name, row) => {
          const { x, y } = rows.at[(row * order.length) / 2]
          return (
            <span key={name} className="row-name" style={rowName(screen.shape, x, y, rows.card)}>
              {name}
            </span>
          )
        })}
      {pick === 'order' && (
        <span className="row-name next" style={{ left: u(rows.at[0].x - rows.card / 2), top: u(rows.at[0].y - rows.card * (cards[0].item.kind === 'tarot' ? TALLEST / 2 : 0.7) - NAME_OVER) }}>
          Next
        </span>
      )}
      {pick === 'offer' && (
        <div className="offers" style={{ top: u(rows.bottom + 2.2) }}>
          {choice.offers!.map(({ id, name }) => (
            <button key={id} className="tb gold named" data-offer={id} onClick={() => onTake(id)}>
              {name}
            </button>
          ))}
        </div>
      )}
      {hasDone && (
        <button
          className="tb gold named done"
          disabled={!isMoving && (picked.length < least || told?.isNo)}
          style={{ top: u(rows.bottom + 2.2) }}
          onClick={() => {
            sound.pick(4)
            onAnswer(isMoving ? order : picked)
          }}
        >
          Done
        </button>
      )}
    </div>
  )
}

/** "Top" and "Bottom" stand beside their row. An upright phone has no room there, so they stand over it. */
const rowName = (shape: Shape, x: number, y: number, card: number): CSSProperties =>
  shape === 'upright' ? { left: u(x - card / 2), top: u(y - card * 0.7 - 2.4) } : { left: u(x - card * 0.62), top: u(y), translate: '-100% -50%' }
