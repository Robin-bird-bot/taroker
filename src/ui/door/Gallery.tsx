import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Game } from '../../data'
import { level, move } from '../feel/run'
import { sound } from '../feel/sound'
import { go, goBack, type CardSet } from '../router'
import { exhibits, SET_NAMES, tabsOf, type Exhibit } from './exhibits'
import { Night, PageBox, TINTS } from './Night'
import './gallery.css'

/** Every card of a game. It only shows them, and never changes a game. */
export function Gallery({ game, set: asked, cardId }: { game: Game; set: CardSet; cardId?: string }) {
  const tabs = useMemo(() => tabsOf(game), [game])
  const set = tabs.includes(asked) ? asked : tabs[0]
  const groups = useMemo(() => exhibits(game, set), [game, set])
  const all = groups.flatMap(({ cards }) => cards)
  const at = all.findIndex(({ id }) => id === cardId)
  const open = all[at] as Exhibit | undefined
  const list = useRef<HTMLDivElement>(null)

  const show = (card: string, replace = false) => go({ screen: 'cards', game, set, card }, { replace })
  // Closing a card leaves you at the one you were looking at last.
  const last = useRef<string>(undefined)
  useEffect(() => {
    if (open) return void (last.current = open.id)
    const card = last.current && list.current?.querySelector<HTMLElement>(`[data-card="${last.current}"]`)
    last.current = undefined
    if (!card) return
    card.scrollIntoView({ block: 'nearest' })
    card.focus({ preventScroll: true })
  }, [open])

  return (
    <Night title="Gallery" game={game} onBack={() => goBack({ screen: 'game', game })}>
      {() => (
        <>
          <div className="gallery-behind" inert={open !== undefined}>
            <PageBox name="Gallery" color={TINTS[game]} className="gallery" onBack={() => goBack({ screen: 'game', game })}>
              <div className="gallery-tabs" role="tablist" aria-label="Kinds of cards">
                {tabs.map((each) => (
                  <button
                    key={each}
                    role="tab"
                    aria-selected={each === set}
                    onClick={() => {
                      if (each === set) return
                      sound.pick(3)
                      go({ screen: 'cards', game, set: each }, { replace: true })
                    }}
                  >
                    {SET_NAMES[each]}
                  </button>
                ))}
              </div>
              {/* Another tab starts at its top. */}
              <div key={set} ref={list} className={`setup-page gallery-page of-${set}`} role="tabpanel" aria-label={SET_NAMES[set]}>
                {groups.map(({ name, cards }, i) => (
                  <section key={name ?? i}>
                    {name && <h3>{name}</h3>}
                    <div className="gallery-cards">
                      {cards.map((card) => (
                        <InList
                          key={card.id}
                          card={card}
                          onOpen={() => {
                            sound.flick(0.9)
                            show(card.id)
                          }}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </PageBox>
          </div>
          {open && (
            <UpClose
              card={open}
              onStep={(by) => {
                sound.flick(0.8)
                show(all[(at + by + all.length) % all.length].id, true)
              }}
              onClose={() => {
                sound.drop()
                goBack({ screen: 'cards', game, set })
              }}
            />
          )}
        </>
      )}
    </Night>
  )
}

function InList({ card, onOpen }: { card: Exhibit; onOpen: () => void }) {
  const [isAlive, setAlive] = useState(false)
  return (
    <button
      className="gallery-card"
      data-card={card.id}
      aria-label={card.name}
      style={{ '--tall': card.tall } as CSSProperties}
      onClick={onOpen}
      onPointerEnter={({ pointerType }) => pointerType === 'mouse' && setAlive(true)}
      onPointerLeave={() => setAlive(false)}
    >
      <span className="gallery-look" aria-hidden="true">
        {card.look(isAlive)}
      </span>
      {card.label && <b>{card.label}</b>}
    </button>
  )
}

const LEFT = 'M4 0h1v1h-1zM3 1h2v1h-2zM2 2h2v1h-2zM1 3h2v1h-2zM0 4h2v1h-2zM1 5h2v1h-2zM2 6h2v1h-2zM3 7h2v1h-2zM4 8h1v1h-1z'
const RIGHT = 'M0 0h1v1h-1zM0 1h2v1h-2zM1 2h2v1h-2zM2 3h2v1h-2zM3 4h2v1h-2zM2 5h2v1h-2zM1 6h2v1h-2zM0 7h2v1h-2zM0 8h1v1h-1z'
const Arrow = ({ by, onStep }: { by: 1 | -1; onStep: (by: 1 | -1) => void }) => (
  <button
    className={`gallery-arrow ${by < 0 ? 'left' : 'right'}`}
    aria-label={by < 0 ? 'Last card' : 'Next card'}
    onClick={(event) => {
      event.stopPropagation()
      onStep(by)
    }}
  >
    <svg viewBox="0 0 5 9" shapeRendering="crispEdges" aria-hidden="true">
      <path d={by < 0 ? LEFT : RIGHT} fill="currentColor" />
    </svg>
  </button>
)

/** How far a finger must travel sideways to count as a swipe. */
const SWIPE = 40

/** One card over the darkened gallery. Arrows, keys and swipes go to the next, and a click anywhere else closes it. */
function UpClose({ card, onStep, onClose }: { card: Exhibit; onStep: (by: 1 | -1) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const look = useRef<HTMLDivElement>(null)
  /** Which way it came in from. 0 for the first one. */
  const came = useRef(0)
  const from = useRef<{ x: number; y: number } | null>(null)
  const wasSwiped = useRef(false)
  const step = (by: 1 | -1) => {
    came.current = by
    onStep(by)
  }

  useEffect(() => box.current!.focus(), [])
  useLayoutEffect(() => {
    if (!level()) return
    const by = came.current
    move(look.current!, by ? [{ translate: `${by * 9}% 0`, opacity: 0.2 }, { translate: '0 0', opacity: 1 }] : [{ scale: 0.55, opacity: 0.3 }, { scale: 1, opacity: 1 }], by ? 130 : 160, { easing: 'steps(5)' })
  }, [card.id])

  const pressed = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape') onClose()
    else if (event.key === 'ArrowLeft') step(-1)
    else if (event.key === 'ArrowRight') step(1)
    else return
    // The window behind it listens for Escape too.
    event.preventDefault()
    event.stopPropagation()
  })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => pressed(event)
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const { title, text } = card
  return (
    <div
      ref={box}
      className={`up-close ${text ? 'with-text' : ''} ${card.tall <= 1 ? 'square' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={card.name}
      tabIndex={-1}
      onPointerDown={({ clientX, clientY }) => {
        from.current = { x: clientX, y: clientY }
        wasSwiped.current = false
      }}
      onPointerCancel={() => (from.current = null)}
      onPointerUp={({ clientX, clientY }) => {
        if (!from.current) return
        const [across, down] = [clientX - from.current.x, clientY - from.current.y]
        from.current = null
        if (Math.abs(across) < SWIPE || Math.abs(across) < Math.abs(down) * 1.5) return
        wasSwiped.current = true
        step(across < 0 ? 1 : -1)
      }}
      // With a mouse, a click follows the swipe.
      onClick={() => !wasSwiped.current && onClose()}
    >
      <Arrow by={-1} onStep={step} />
      <div className="up-close-card">
        <div ref={look} className="gallery-look" style={{ '--tall': card.tall } as CSSProperties}>
          {(card.upClose ?? (() => card.look(true)))()}
        </div>
        {text && title && <b>{title}</b>}
        {text && <p>{text}</p>}
      </div>
      <Arrow by={1} onStep={step} />
    </div>
  )
}
