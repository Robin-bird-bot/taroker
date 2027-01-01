import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react'
import { asItem } from '../../cards/catalogue'
import { Card } from '../../cards/Card'
import { later, level, move } from '../../feel/run'
import { secret, sound } from '../../feel/sound'
import type { Screen } from '../../table/screen'
import { colorsOf } from '../fields/paint'
import { toggled, type ArmCard, type ArmingInfo } from '../itemData'
import { TarotCard } from '../pieces/TarotCard'
import { ItemCard } from '../pieces/Ware'
import type { TableActions } from '../tableData'
import type { Places } from './places'

/*
 * Choosing your War items before a round begins: your cards of them lie over the table, and your hand stays in view below.
 * Then it asks what some of them need: a side of the table, a rank, or a Tarot. The other player learns nothing of it.
 */

/** The widest a card gets, and the room between two of them and round them all, in u. */
const SIZES = {
  computer: { widest: 19.6, gap: 2, around: 12, above: 4, answers: 12 },
  sideways: { widest: 17, gap: 1.2, around: 20, above: 2.2, answers: 0 },
  upright: { widest: 18, gap: 1.5, around: 2.4, above: 1.4, answers: 8 },
}
/** How wide so many cards can be in this room, in as many rows as make them largest. */
function fit(count: number, across: number, down: number, { widest, gap }: { widest: number; gap: number }): { width: number; columns: number } {
  const ways = [1, 2, 3, 4].map((rows) => {
    const columns = Math.ceil(count / rows)
    return { columns, width: Math.min(widest, (across - gap * (columns - 1)) / columns, (down - gap * (rows - 1)) / rows / 1.4) }
  })
  return ways.reduce((best, way) => (way.width > best.width + 0.3 ? way : best))
}

type Choice = Parameters<TableActions['arm']>[0][number]

interface ArmingProps {
  arming: ArmingInfo
  places: Places
  screen: Screen
  /** The colours of the other player and of you, as in `arming.sides`. */
  colors: string[]
  onArm: TableActions['arm']
}
export function Arming({ arming, places, screen, colors, onArm }: ArmingProps) {
  const [picked, setPicked] = useState<string[]>([])
  /** What has been answered so far, once "Play" was pressed. Null while choosing. */
  const [answers, setAnswers] = useState<Choice[] | null>(null)
  const { cards } = arming
  const chosen = picked.map((id) => cards.find((card) => card.id === id)!)
  const asked = answers && chosen.find(({ id, asks }) => asks !== 'nothing' && !answers.some(({ item }) => item === id))

  const goOn = (next: Choice[]) => {
    if (chosen.every(({ id, asks }) => asks === 'nothing' || next.some(({ item }) => item === id))) {
      onArm(picked.map((id) => next.find(({ item }) => item === id) ?? { item: id }))
    } else setAnswers(next)
  }
  const answer = (more: Omit<Choice, 'item'>) => goOn([...answers!, { item: asked!.id, ...more }])
  const back = () => {
    sound.drop()
    setAnswers(null)
  }
  const pick = (card: ArmCard) => {
    if (!card.asks) return sound.drop()
    const next = toggled(picked, card, arming)
    sound.pick(secret(1 + next.length * 2, 3))
    setPicked(next)
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !answers) return
    event.preventDefault()
    event.stopImmediatePropagation()
    back()
  })
  useEffect(() => {
    const press = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', press, true)
    return () => window.removeEventListener('keydown', press, true)
  }, [])

  const size = SIZES[screen.shape]
  const end = screen.height - places.bottom
  const start = screen.shape === 'upright' ? places.top : 0
  const room = { across: (screen.shape === 'upright' ? screen.width : Math.min(screen.full, 176)) - size.around, down: end - start - 2 * size.above - size.answers }

  if (asked?.asks === 'side') return <Sides arming={arming} card={asked} places={places} colors={colors} onSide={(side) => answer({ side })} onBack={back} />
  return (
    <div className="arming" style={{ '--end': end, '--start': start, '--wide': screen.full, '--gap': size.gap } as CSSProperties} role="group" aria-label="Your War items" {...quiet}>
      {asked ? (
        <Asking key={asked.id} card={asked} onRank={(rank) => answer({ rank })} onTarot={(tarot) => answer({ tarot })} onBack={back} />
      ) : (
        <Hand
          arming={arming}
          picked={picked}
          {...fit(cards.length, room.across, room.down, size)}
          gap={size.gap}
          onPick={pick}
          onPlay={() => {
            sound.ready(2)
            goOn([])
          }}
          onSave={() => {
            sound.ready(1)
            onArm([])
          }}
        />
      )}
    </div>
  )
}
/** Nothing that is clicked here is a click on the table below. */
const quiet = { onPointerDown: (event: { stopPropagation: () => void }) => event.stopPropagation() }

/** Cards come one after another. */
const riffle = (count: number) => Array.from({ length: count }, (_, i) => later(i * 40, () => sound.riffle(i)))

interface HandProps {
  arming: ArmingInfo
  picked: string[]
  width: number
  columns: number
  gap: number
  onPick: (card: ArmCard) => void
  onPlay: () => void
  onSave: () => void
}
function Hand({ arming: { cards }, picked, width, columns, gap, onPick, onPlay, onSave }: HandProps) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    riffle(secret(cards.length, 3))
    if (!level()) return
    move(box.current!.parentElement!, [{ opacity: 0 }, { opacity: 1 }], 160, { easing: 'steps(5)' })
    ;[...box.current!.children].forEach((card, i) =>
      move(card, [{ transform: 'translateY(60%) scale(0.8)', opacity: 0 }, { transform: 'translateY(-4%)', opacity: 1, offset: 0.7 }, { transform: 'none' }], 240, { delay: i * 60, fill: 'backwards', easing: 'steps(9)' }),
    )
    // Only as they come.
  }, [])
  return (
    <>
      <div ref={box} className="arming-cards" style={{ width: `calc(${columns * width + (columns - 1) * gap + 0.05} * var(--u))` }}>
        {cards.map((card) => (
          <button
            key={card.id}
            className={`arming-card ${picked.includes(card.id) ? 'chosen' : ''} ${card.asks ? '' : 'not-now'}`}
            style={{ width: `calc(${width} * var(--u))` }}
            data-arm={card.id}
            aria-label={`${card.name}. ${card.text}${card.count > 1 ? ` You have ${card.count}.` : ''}`}
            aria-pressed={picked.includes(card.id)}
            aria-disabled={!card.asks}
            onClick={() => onPick(card)}
          >
            <ItemCard item={card.id} />
            {card.count > 1 && <b className="arming-count">×{card.count}</b>}
          </button>
        ))}
      </div>
      <div className="arming-answers">
        <button className="war-answer yes" disabled={picked.length === 0} onClick={onPlay}>
          Play
        </button>
        <button className="war-answer" onClick={onSave}>
          Save
        </button>
      </div>
    </>
  )
}

/** The card itself, and next to it everything it can be used on. */
function Asking({ card, onRank, onTarot, onBack }: { card: ArmCard; onRank: (rank: ArmCard['ranks'][number]) => void; onTarot: (tarot: ArmCard['tarots'][number]['id']) => void; onBack: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    riffle(secret(box.current!.children.length, 5))
    if (level()) {
      ;[...box.current!.children].forEach((choice, i) => move(choice, [{ transform: 'translateY(30%) scale(0.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], 170, { delay: i * 18, fill: 'backwards', easing: 'steps(7)' }))
    }
  }, [])
  const take = (act: () => void) => () => {
    sound.pick(secret(5, 3))
    act()
  }
  return (
    <>
      <div className="arming-ask">
        <div className="arming-item">
          <ItemCard item={card.id} />
        </div>
        <div ref={box} className={card.asks === 'tarot' ? 'arming-tarots' : `arming-ranks of-${card.ranks.length}`}>
          {card.asks === 'tarot'
            ? card.tarots.map((tarot) => (
                <button key={tarot.id} data-choice={tarot.id} aria-label={tarot.name} onClick={take(() => onTarot(tarot.id))}>
                  <TarotCard tarot={tarot} />
                </button>
              ))
            : card.ranks.map((rank) => (
                <button key={rank} data-choice={rank} onClick={take(() => onRank(rank))}>
                  <Card item={asItem({ rank, suit: 'cups' })} game="warot" />
                </button>
              ))}
        </div>
      </div>
      <div className="arming-answers">
        <button className="war-answer" onClick={onBack}>
          Back
        </button>
      </div>
    </>
  )
}

/** Which half of the table a Battlefield covers. Anywhere else takes it back. */
function Sides({ arming: { sides }, card, places, colors, onSide, onBack }: { arming: ArmingInfo; card: ArmCard; places: Places; colors: string[]; onSide: (side: number) => void; onBack: () => void }) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    sound.pick(3)
    first.current?.focus({ preventScroll: true })
  }, [])
  const u = (size: number) => `calc(${size} * var(--u))`
  const { top, height, split } = places.ground
  return (
    <div className="arming-sides" {...quiet} onClick={onBack}>
      {sides.map(({ side, label }, i) => (
        <button
          key={side}
          ref={i ? first : null}
          data-half={i ? 'you' : 'them'}
          aria-label={`${card.name} on ${label.replace(/^Your/, 'your')}`}
          style={{ left: u(places.side), right: u(places.side), top: u(i ? top + height * split : places.top), height: u(i ? height * (1 - split) + 0.62 : height * split + 0.62), '--own': colors[i], '--card': colorsOf(card.id).line } as CSSProperties}
          onClick={(event) => {
            event.stopPropagation()
            sound.slam(0.5)
            onSide(side)
          }}
        >
          <b>{label}</b>
        </button>
      ))}
    </div>
  )
}
