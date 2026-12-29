import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { HAND, HANDS, rankPoints, type HandId } from '../../games/taroker/hands'
import { asItem } from '../cards/catalogue'
import { Card } from '../cards/Card'
import { kick, shake } from '../feel/moves'
import { burst, WHITE } from '../feel/particles'
import { begin, level, move, nap } from '../feel/run'
import { sound } from '../feel/sound'
import { middle, stage } from '../feel/stage'
import { Panel } from '../table/Panel'
import type { Screen } from '../table/screen'
import { Star } from '../table/Star'
import { face } from './choices'
import { exampleOf, partsOfHand } from './examples'
import { heldHands } from './picks'
import { heatOf, tierOf } from './scoring'
import { viewOf } from './sight'
import type { TableActions, TarokerScene } from './tableData'
import './guide.css'

/*
 * The hand guide: a ladder of all ten hands, best on top. Choosing a rung deals an example and counts its points.
 * Hands you hold right now have a star, and can be picked from here.
 */

interface Props {
  scene: TarokerScene
  screen: Screen
  /** You can pick cards now. */
  canTake: boolean
  onTake: TableActions['take']
  onClose: () => void
}

export function HandGuide({ scene, screen, canTake, onTake, onClose }: Props) {
  const held = useMemo(() => heldHands(viewOf(scene)), [scene])
  // It opens on the best one you hold.
  const [shown, setShown] = useState(() => {
    const hand = HANDS.find(({ id }) => held.has(id))?.id ?? 'royal-flush'
    return { hand: hand as HandId, cards: exampleOf(hand), deal: 0 }
  })
  const show = (hand: HandId) => {
    sound.pick(Math.min(6, 1 + tierOf(hand)))
    setShown(({ deal }) => ({ hand, cards: exampleOf(hand), deal: deal + 1 }))
  }
  const { name, needs } = HAND[shown.hand]
  const yours = held.get(shown.hand)
  return (
    <Panel label="Poker hands" screen={screen} onClose={onClose} className="guide">
      <ol className="guide-rungs">
        {HANDS.map(({ id, name, bonus }, i) => (
          <li key={id} style={{ '--h': heatOf(id), '--long': `${100 - i * 6}%` } as CSSProperties}>
            <button
              aria-pressed={id === shown.hand}
              onClick={() => show(id)}
              onPointerEnter={({ pointerType }) => pointerType === 'mouse' && id !== shown.hand && show(id)}
            >
              <b>{name}</b>
              <em>{bonus > 0 && `+${bonus}`}</em>
              <Star on={held.has(id)} />
              {held.has(id) && <span className="sr-only">You have it</span>}
            </button>
          </li>
        ))}
      </ol>
      <div className="guide-example" style={{ '--h': heatOf(shown.hand) } as CSSProperties}>
        <h2 key={shown.hand}>{name}</h2>
        <p>{needs}</p>
        <Example key={shown.deal} hand={shown.hand} cards={shown.cards} onAnother={() => show(shown.hand)} />
        <div className="guide-yours">
          {yours && (
            <button disabled={!canTake} onClick={() => onTake(yours)}>
              Your hand
              <span style={{ '--count': yours.cards.length } as CSSProperties}>
                {yours.cards.map(({ card }) => {
                  const { id, item } = face(card)
                  return <Card key={id} item={item} game="taroker" />
                })}
              </span>
              <b>{yours.total}</b>
            </button>
          )}
        </div>
      </div>
    </Panel>
  )
}

/** How far the counting has come. */
interface Count {
  /** This many cards have added their points. */
  cards: number
  /** This many parts of the hand have lit up. */
  parts: number
  total: number
  /** The bonus stands beside the total, and is about to be added to it. */
  isAdding: boolean
}

function Example({ hand, cards, onAnother }: { hand: HandId; cards: ReturnType<typeof exampleOf>; onAnother: () => void }) {
  const { bonus, name } = HAND[hand]
  const points = cards.map(({ rank }) => rankPoints(rank))
  const total = points.reduce((sum, each) => sum + each, bonus)
  const parts = partsOfHand(hand, cards)
  // Without effects everything is there at once.
  const [count, setCount] = useState<Count>(() => (level() ? { cards: 0, parts: 0, total: 0, isAdding: false } : { cards: cards.length, parts: parts.length, total, isAdding: false }))
  const box = useRef<HTMLButtonElement>(null)
  const number = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!level()) return
    let isOn = true
    const tier = tierOf(hand)
    const count = async () => {
      const places = [...box.current!.querySelectorAll('.guide-card')]
      const { u } = stage
      places.forEach((place, i) => {
        const [aside, lean] = [(places.length / 2 - i) * 3 * u, (i - places.length / 2) * 16]
        const steps = [{ transform: `translate(${aside}px,${14 * u}px) rotate(${lean}deg) scale(.5)`, opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'translateY(-6%) scale(1.06)', offset: 0.8 }, { transform: 'none' }]
        move(place, steps, 300, { delay: i * 60, fill: 'backwards', easing: 'ease-out' })
      })
      let sum = 0
      for (const [i, each] of points.entries()) {
        await nap(i ? 72 : 230)
        if (!isOn) return
        sound.settle(i)
        sum += each
        setCount({ cards: i + 1, parts: 0, total: sum, isAdding: false })
        kick(number.current, 1.25, 130)
      }
      // What makes it a hand lights up.
      await nap(140)
      for (const [i, part] of parts.entries()) {
        if (!isOn) return
        setCount((now) => ({ ...now, parts: i + 1 }))
        for (const at of part) move(places[at], [{ transform: 'none' }, { transform: 'translateY(-9%) scale(1.07)' }, { transform: 'none' }], 240, { easing: 'steps(7)' })
        sound.pop(i + 1)
        await nap(parts.length > 3 ? 60 : 150)
      }
      if (!bonus) return
      await nap(120)
      if (!isOn) return
      setCount((now) => ({ ...now, isAdding: true }))
      sound.ready(Math.max(1, tier))
      await nap(420)
      if (!isOn) return
      setCount((now) => ({ ...now, total, isAdding: false }))
      kick(number.current, 1.5, 220)
      burst(middle(number.current!), { n: 10 + tier * 8, colors: [heatOf(hand), WHITE, '#f2b632'], speed: 2 + tier * 0.4, up: 0.9, life: 30 })
      if (tier > 2) shake(tier * 0.5)
    }
    begin(count())
    return () => {
      isOn = false
    }
    // It counts once. Another example is another one of these.
  }, [])

  const lit = parts.slice(0, count.parts).flat()
  return (
    <>
      <button ref={box} className="guide-cards" style={{ '--count': cards.length } as CSSProperties} aria-label={`Another ${name}`} onClick={onAnother}>
        {cards.map((card, i) => (
          <span key={i} className={`guide-card ${lit.includes(i) ? 'lit' : ''}`}>
            {i < count.cards && <i>{`+${points[i]}`}</i>}
            <Card item={asItem(card)} game="taroker" />
          </span>
        ))}
      </button>
      <strong className="guide-total">
        <b ref={number}>{count.total}</b>
        {count.isAdding && <em>{`+${bonus}`}</em>}
      </strong>
    </>
  )
}
