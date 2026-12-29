import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { RITUALS, TAROTS } from '../../../data'
import { STANDARD, type GameSettings } from '../../../games/taroker/settings'
import { Card } from '../../cards/Card'
import { level, move } from '../../feel/run'
import { drawOutline } from '../../feel/sky'
import { sound } from '../../feel/sound'
import { go, goBack, goOn, type SetupPage } from '../../router'
import { useSettings } from '../../settings'
import { Portrait } from '../../table/Portrait'
import { screenStyle, useScreen, type Shape } from '../../table/screen'
import { Star } from '../../table/Star'
import { COLORS } from '../colors'
import { RitualItem } from '../layouts/Rituals'
import { Stars } from '../layouts/Sky'
import { newGame, useCanContinue } from '../store'
import { skyCard } from '../words'
import { choose, chooseSeats, chosen, NORMAL, useChosen } from './chosen'
import { PlayersPage, RitualsPage, RulesPage, TarotsPage } from './pages'
import { SkyPage } from './SkyPage'
import './setup.css'

/*
 * Before a game: six windows over a quiet starry sky. Each opens its own page, and Ready begins the game. A game that
 * is going on waits behind it until then.
 */

interface Window {
  id: SetupPage | 'ready'
  name: string
  color: string
}
const WINDOWS: Window[] = [
  { id: 'players', name: 'Players', color: '#e8843c' },
  { id: 'rules', name: 'Game Rules', color: '#f2b632' },
  { id: 'tarots', name: 'Tarots', color: '#d9554a' },
  { id: 'rituals', name: 'Rituals', color: '#9a5fe0' },
  { id: 'sky', name: 'Constellations', color: '#6f8fe8' },
  { id: 'ready', name: 'Ready', color: '#3fc79a' },
]
const PAGES: Record<SetupPage, () => ReactNode> = { players: PlayersPage, rules: RulesPage, tarots: TarotsPage, rituals: RitualsPage, sky: SkyPage }
/** Which settings each page is about. */
const ABOUT: Record<SetupPage, (keyof GameSettings)[]> = {
  players: [],
  rules: ['wins', 'lastRound', 'hands', 'discards', 'handSize', 'timer'],
  tarots: ['burdens', 'tarots'],
  rituals: ['rituals', 'ritualsOff', 'picks', 'picksAfterLoss', 'places', 'locked'],
  sky: ['sky'],
}
/** The colour of the stars behind it. */
const NIGHT = 230

export function Setup({ page }: { page: SetupPage | null }) {
  const [box, screen] = useScreen()
  const { effects } = useSettings()
  const isGoing = useCanContinue()
  const back = () => goBack(page ? { screen: 'play', game: 'taroker', setup: 'all' } : isGoing ? { screen: 'play', game: 'taroker' } : { screen: 'menu' })
  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape') back()
  })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => onEscape(event)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const leaving = useRef(false)
  const start = () => {
    if (leaving.current) return
    leaving.current = true
    sound.pick(6)
    const begin = () => {
      const { seats, settings } = chosen()
      newGame(seats - 1, settings)
      goOn({ screen: 'play', game: 'taroker' })
    }
    if (level() && box.current) move(box.current, [{ opacity: 1 }, { opacity: 0 }], 260, { easing: 'steps(6)', fill: 'forwards' }).onfinish = begin
    else begin()
  }
  const goBackSound = () => {
    sound.drop()
    back()
  }

  return (
    <main className={`taroker-setup ${effects === 'off' ? 'still' : ''}`}>
      <h1 className="sr-only">A new game of Taroker</h1>
      {screen && <Stars hue={NIGHT} screen={screen} />}
      <div ref={box} className="table-room">
        {screen && (
          <div className={`setup ${screen.shape}`} style={screenStyle(screen)}>
            {page ? (
              <Page key={page} page={page} onBack={goBackSound} />
            ) : (
              <>
                <BackButton onBack={goBackSound} />
                <Windows
                  shape={screen.shape}
                  onOpen={(id) => {
                    if (id === 'ready') return start()
                    sound.pick(3)
                    go({ screen: 'play', game: 'taroker', setup: id })
                  }}
                />
              </>
            )}
          </div>
        )}
      </div>
    </main>
  )
}

const ARROW = 'M3 0h1v1h-1zM2 1h2v1h-2zM1 2h2v1h-2zM0 3h7v1h-7zM1 4h2v1h-2zM2 5h2v1h-2zM3 6h1v1h-1z'
const BackButton = ({ onBack }: { onBack: () => void }) => (
  <button className="setup-back" onClick={onBack}>
    <svg viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true">
      <path d={ARROW} fill="currentColor" />
    </svg>
    Back
  </button>
)

function Windows({ shape, onOpen }: { shape: Shape; onOpen: (id: Window['id']) => void }) {
  const list = useRef<HTMLDivElement>(null)
  // They slide in from both sides, one after another.
  useLayoutEffect(() => {
    if (!level()) return
    ;[...list.current!.children].forEach((each, i) =>
      move(each, [{ opacity: 0, translate: `${i % 2 ? 4 : -4}vw 0` }, { opacity: 1, translate: '0 0' }], 190, { delay: i * 35, fill: 'backwards', easing: 'steps(6)' }),
    )
  }, [])
  return (
    <div ref={list} className="setup-windows">
      {WINDOWS.map(({ id, name, color }) => (
        <button key={id} className={`setup-window ${id}`} style={{ '--c': color } as CSSProperties} onClick={() => onOpen(id)}>
          <b>{name}</b>
          <span aria-hidden="true">
            <Pictures of={id} shape={shape} />
          </span>
        </button>
      ))}
    </div>
  )
}

const FEW_TAROTS = [1, 10, 13, 16, 17, 18, 19].map((number) => TAROTS.taroker[number])
const FEW_RITUALS = [61, 50, 85, 237, 39, 97].map((id) => RITUALS.find((ritual) => ritual.id === id)!)
const FEW_SKIES = (['leo', 'orion', 'scorpius'] as const).map(skyCard)

/** What a window shows beside its name. */
function Pictures({ of, shape }: { of: Window['id']; shape: Shape }) {
  const { seats, settings } = useChosen()
  const isWide = shape === 'computer'
  switch (of) {
    case 'players':
      // You are last at the table.
      return [...COLORS.slice(1, seats), COLORS[0]].map((color) => (
        <span key={color} style={{ '--c': color } as CSSProperties}>
          <Portrait />
        </span>
      ))
    case 'rules':
      return Array.from({ length: Math.min(5, settings.wins) }, (_, i) => <Star key={i} on />)
    case 'tarots':
      return FEW_TAROTS.map((tarot, i) => (
        <span key={tarot.id} className="setup-card" style={{ rotate: `${(i - 3) * 2.5}deg`, translate: `0 ${Math.abs(i - 3) * 3}%` }}>
          <Card item={{ kind: 'tarot', id: tarot.id, tarot }} game="taroker" showText={false} decorative />
        </span>
      ))
    case 'rituals':
      return FEW_RITUALS.slice(0, isWide ? 6 : 5).map((ritual, i) => (
        <span key={ritual.id} className="setup-item" style={{ animationDelay: `${i * -700}ms` }}>
          <RitualItem ritual={ritual} />
        </span>
      ))
    case 'sky':
      return FEW_SKIES.slice(0, isWide ? 3 : 2).map((sky) => <Outline key={sky.id} sky={sky} />)
    case 'ready':
      return null
  }
}
function Outline({ sky }: { sky: (typeof FEW_SKIES)[number] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => drawOutline(canvas.current!, sky, 40), [sky])
  return <canvas ref={canvas} className="px" />
}

function Page({ page, onBack }: { page: SetupPage; onBack: () => void }) {
  const Contents = PAGES[page]
  const { name, color } = WINDOWS.find(({ id }) => id === page)!
  const box = useRef<HTMLDivElement>(null)
  // The page rolls open from its middle.
  useLayoutEffect(() => {
    if (level()) move(box.current!, [{ scale: '1 .2', opacity: 0.3 }, { scale: '1 1', opacity: 1 }], 150, { easing: 'steps(5)' })
  }, [])
  /** Starting over also closes whatever is open on the page. */
  const [resets, setResets] = useState(0)
  const reset = () => {
    sound.coin()
    setResets(resets + 1)
    if (page === 'players') chooseSeats(NORMAL.seats)
    choose(Object.fromEntries(ABOUT[page].map((setting) => [setting, STANDARD[setting]])))
  }
  return (
    <section ref={box} className={`box setup-box ${page}`} style={{ '--c': color } as CSSProperties} aria-label={name}>
      <header>
        <BackButton onBack={onBack} />
        <h2>{name}</h2>
        <button className="setup-reset" onClick={reset}>
          Reset
        </button>
      </header>
      <Contents key={resets} />
    </section>
  )
}
