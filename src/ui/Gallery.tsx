import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { GAME_INFO, GAMES, type Game } from '../data'
import { isJoker, RANKS, SUITS } from '../engine/cards'
import { Card } from './cards/Card'
import { cardName, catalogue, type AnyCard } from './cards/catalogue'
import { CardDetails } from './CardDetails'
import { Preview } from './Preview'
import { go, goBack, type CardSet } from './router'
import { ScreenHeader } from './ScreenHeader'

const HOVER_DELAY = 300
const HOLD_DELAY = 400
/** A finger may wobble this far and still count as holding still. */
const WOBBLE = 10

const SETS: { id: CardSet; name: string }[] = [
  { id: 'tarots', name: 'Tarots' },
  { id: 'playing', name: 'Playing cards' },
]

/** Playing cards line up in one row per suit on a tall screen, two suits per row on a phone. */
function gridPlace(item: AnyCard): CSSProperties | undefined {
  if (item.kind === 'tarot') return undefined
  if (item.kind === 'back') return item.of === 'tarots' ? undefined : place(2, 13, 0, 27)
  if (isJoker(item.card)) return place(item.card.joker - 1, 13, item.card.joker - 1, 26)
  const suit = SUITS.indexOf(item.card.suit)
  const rank = RANKS.indexOf(item.card.rank)
  return place(suit, rank, suit % 2, rank + 13 * Math.floor(suit / 2))
}
const place = (row4: number, col4: number, row2: number, col2: number) =>
  ({ '--row4': row4 + 1, '--col4': col4 + 1, '--row2': row2 + 1, '--col2': col2 + 1 }) as CSSProperties

export function Gallery({ game, set, cardId }: { game: Game; set: CardSet; cardId?: string }) {
  const items = useMemo(() => catalogue(game, set), [game, set])
  const openIndex = items.findIndex((item) => item.id === cardId)
  const open = items[openIndex]

  const strip = useRef<HTMLDivElement>(null)
  const timer = useRef<number>(undefined)
  const press = useRef<{ x: number; y: number } | null>(null)
  const lastOpen = useRef<string>(undefined)
  const [hover, setHover] = useState<{ item: AnyCard; side: 'left' | 'right' } | null>(null)

  const stopWaiting = () => {
    window.clearTimeout(timer.current)
    press.current = null
  }
  const clearHover = () => {
    stopWaiting()
    setHover(null)
  }
  useEffect(() => stopWaiting, [])

  const show = (item: AnyCard, replace = false) => {
    clearHover()
    go({ screen: 'cards', game, set, card: item.id }, { replace })
  }
  const step = (by: number) => show(items[(openIndex + by + items.length) % items.length], true)

  // Closing the preview leaves you at the card you were last looking at.
  useEffect(() => {
    if (open) lastOpen.current = open.id
    else if (lastOpen.current) {
      strip.current?.querySelector<HTMLElement>(`[data-card="${lastOpen.current}"]`)?.focus()
      lastOpen.current = undefined
    }
  }, [open])

  // A different set of cards starts from its first card.
  useEffect(() => {
    strip.current?.scrollTo({ left: 0 })
  }, [game, set])

  const pointer = (item: AnyCard) => ({
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType !== 'mouse') return
      const card = event.currentTarget.getBoundingClientRect()
      const side = card.left + card.width / 2 < window.innerWidth / 2 ? 'right' : 'left'
      stopWaiting()
      timer.current = window.setTimeout(() => setHover({ item, side }), HOVER_DELAY)
    },
    onPointerLeave: clearHover,
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'mouse') return
      stopWaiting()
      press.current = { x: event.clientX, y: event.clientY }
      timer.current = window.setTimeout(() => show(item), HOLD_DELAY)
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const from = press.current
      if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > WOBBLE) stopWaiting()
    },
    onPointerUp: () => {
      if (press.current) stopWaiting()
    },
    onPointerCancel: stopWaiting,
    onClick: () => {
      if (!open) show(item)
    },
  })

  return (
    <main className="screen">
      <div className="gallery" inert={!!open}>
        <ScreenHeader lettering="ui/cards" label="Cards">
          <div className="tabs" role="group" aria-label="Game">
            {GAMES.map((id) => (
              <button
                key={id}
                className="btn"
                aria-pressed={id === game}
                onClick={() => go({ screen: 'cards', game: id, set }, { replace: true })}
              >
                {GAME_INFO[id].name}
              </button>
            ))}
          </div>
          <div className="tabs" role="group" aria-label="Kind of card">
            {SETS.map(({ id, name }) => (
              <button
                key={id}
                className="btn"
                aria-pressed={id === set}
                onClick={() => go({ screen: 'cards', game, set: id }, { replace: true })}
              >
                {name}
              </button>
            ))}
          </div>
        </ScreenHeader>
        <div
          ref={strip}
          className={`strip ${set}`}
          onScroll={clearHover}
          onWheel={(event) => {
            // An ordinary mouse wheel only turns up and down. Use it to move sideways.
            if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) event.currentTarget.scrollLeft += event.deltaY
          }}
        >
          <ul className="strip-cards">
            {items.map((item) => (
              <li key={item.id} style={gridPlace(item)}>
                <button
                  className="pick"
                  data-card={item.id}
                  aria-label={cardName(item)}
                  onContextMenu={(event) => event.preventDefault()}
                  {...pointer(item)}
                >
                  <Card item={item} game={game} decorative />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {hover && !open && (
        <aside className={`hover-preview ${hover.side}`} aria-hidden="true">
          <Card item={hover.item} game={game} showText={false} decorative />
          <CardDetails item={hover.item} game={game} />
        </aside>
      )}
      {open && (
        <Preview
          item={open}
          game={game}
          place={`${openIndex + 1} / ${items.length}`}
          onPrevious={() => step(-1)}
          onNext={() => step(1)}
          onClose={() => goBack({ screen: 'cards', game, set })}
        />
      )}
    </main>
  )
}
