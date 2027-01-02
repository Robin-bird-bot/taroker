import type { Game } from '../../data'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { useMusic } from '../feel/music'
import { level, move } from '../feel/run'
import { sound } from '../feel/sound'
import { useSettings } from '../settings'
import { screenStyle, useScreen, type Screen } from '../table/screen'
import { behindWindow, useBackdrop } from './Backdrop'
import '../setup/setup.css'
import './door.css'

/** The colour of a game in its windows. */
export const TINTS: Record<Game, string> = { taroker: '#9a6cf0', warot: '#e2642e' }

interface Props {
  title: string
  /** Whose sky is behind it, and whose colours it has. Null while nobody knows. */
  game: Game | null
  /** Whether the ring of the game turns behind it. */
  hasRing?: boolean
  /** False for a screen that fills everything by itself. */
  hasSky?: boolean
  onBack?: () => void
  className?: string
  children: (screen: Screen) => ReactNode
}
function Sky({ game, hasRing }: { game: Game | null; hasRing: boolean }) {
  useBackdrop(behindWindow(game, hasRing), game)
  return null
}
/** Windows in the middle of the sky of their game. Escape goes back. */
export function Night({ title, game, hasRing = true, hasSky = true, onBack, className = '', children }: Props) {
  const [box, screen] = useScreen()
  const { effects } = useSettings()
  useMusic(game && `menu-${game}`)
  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape') onBack?.()
  })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => onEscape(event)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <main className={`taroker-setup ${game ? `g-${game}` : ''} ${effects === 'off' ? 'still' : ''}`}>
      {hasSky && <Sky game={game} hasRing={hasRing} />}
      <h1 className="sr-only">{title}</h1>
      <div ref={box} className="table-room">
        {screen && (
          <div className={`setup ${screen.shape} ${className}`} style={screenStyle(screen)}>
            {children(screen)}
          </div>
        )}
      </div>
    </main>
  )
}

const ARROW = 'M3 0h1v1h-1zM2 1h2v1h-2zM1 2h2v1h-2zM0 3h7v1h-7zM1 4h2v1h-2zM2 5h2v1h-2zM3 6h1v1h-1z'
export const BackButton = ({ onBack }: { onBack: () => void }) => (
  <button
    className="setup-back"
    onClick={() => {
      sound.drop()
      onBack()
    }}
  >
    <svg viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true">
      <path d={ARROW} fill="currentColor" />
    </svg>
    Back
  </button>
)

/** Something that rolls open from its middle. */
export function useRollOpen<Element extends HTMLElement>() {
  const box = useRef<Element>(null)
  useLayoutEffect(() => {
    if (level() && box.current) move(box.current, [{ scale: '1 .2', opacity: 0.3 }, { scale: '1 1', opacity: 1 }], 150, { easing: 'steps(5)' })
  }, [])
  return box
}

/** A page: a window with Back, its name, and maybe a button on the right. */
export function PageBox({ name, color, className, onBack, right, children }: { name: string; color: string; className: string; onBack: () => void; right?: ReactNode; children: ReactNode }) {
  const box = useRollOpen<HTMLElement>()
  return (
    <section ref={box} className={`box setup-box ${className}`} style={{ '--c': color } as CSSProperties} aria-label={name} data-inside>
      <header>
        <BackButton onBack={onBack} />
        <h2>{name}</h2>
        {right}
      </header>
      {children}
    </section>
  )
}
