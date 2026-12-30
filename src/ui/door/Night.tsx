import { useEffect, useEffectEvent, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { level, move } from '../feel/run'
import { sound } from '../feel/sound'
import { useSettings } from '../settings'
import { screenStyle, useScreen, type Screen } from '../table/screen'
import { Stars } from '../taroker/layouts/Sky'
import '../taroker/setup/setup.css'
import './door.css'

/** The colour of the stars behind everything that is not a table. */
const NIGHT = 230

/** A screen that is not a table: a quiet starry sky with windows in the middle. Escape goes back. */
export function Night({ title, onBack, className = '', children }: { title: string; onBack?: () => void; className?: string; children: (screen: Screen) => ReactNode }) {
  const [box, screen] = useScreen()
  const { effects } = useSettings()
  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape') onBack?.()
  })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => onEscape(event)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <main className={`taroker-setup ${effects === 'off' ? 'still' : ''}`}>
      <h1 className="sr-only">{title}</h1>
      {screen && <Stars hue={NIGHT} screen={screen} />}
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
    <section ref={box} className={`box setup-box ${className}`} style={{ '--c': color } as CSSProperties} aria-label={name}>
      <header>
        <BackButton onBack={onBack} />
        <h2>{name}</h2>
        {right}
      </header>
      {children}
    </section>
  )
}
