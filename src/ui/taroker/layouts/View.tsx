import { useEffect, useEffectEvent, type CSSProperties } from 'react'
import { sound } from '../../feel/sound'
import { CHOICES, updateSettings, useSettings, type Settings } from '../../settings'
import { FanSize } from '../../table/FanSize'
import type { Shape } from '../../table/screen'

/*
 * How the table looks: how solid the played hands are, how much of the Constellation shows behind them, and what the
 * planets are drawn like. The window is small and lies over the table, so you see what you change.
 */

/** How strongly the Constellation shows. */
const SHOWS: Record<Settings['skyShows'], number> = { normal: 1, low: 0.5, 'super low': 0.2, none: 0 }
/** Hands can never be made invisible. */
export const LEAST_SOLID = 0.15

/** For the table: its hands and its Constellation follow these. */
export function useLook(): CSSProperties {
  const { solidHands, skyShows } = useSettings()
  return { '--solid': Math.min(1, Math.max(LEAST_SOLID, solidHands)), '--sky-shows': SHOWS[skyShows] } as CSSProperties
}

const EYE = ['..#####..', '.#.....#.', '#...#...#', '#..###..#', '#...#...#', '.#.....#.', '..#####..']
const eye = EYE.flatMap((row, y) => [...row].flatMap((pixel, x) => (pixel === '#' ? [`M${x} ${y}h1v1h-1z`] : []))).join('')
export const EyeButton = ({ isOpen, onClick }: { isOpen: boolean; onClick: () => void }) => (
  <button className="tb quiet eye-button" aria-label="How the table looks" aria-expanded={isOpen} onClick={onClick}>
    <svg viewBox="0 0 9 7" shapeRendering="crispEdges" aria-hidden="true">
      <path d={eye} />
    </svg>
  </button>
)

function Row({ label, name }: { label: string; name: 'skyShows' | 'planets' }) {
  const now = useSettings()[name]
  return (
    <div className="view-row" role="group" aria-label={label}>
      <span>{label}</span>
      {CHOICES[name].map((choice) => (
        <button
          key={choice}
          aria-pressed={now === choice}
          onClick={() => {
            updateSettings({ [name]: choice })
            sound.pick(3)
          }}
        >
          {choice}
        </button>
      ))}
    </div>
  )
}

export function ViewWindow({ shape, onClose }: { shape: Shape; onClose: () => void }) {
  const { solidHands } = useSettings()
  const close = useEffectEvent(onClose)
  useEffect(() => {
    const onDown = ({ target }: PointerEvent) => {
      if (target instanceof Element && !target.closest('.view-window, .eye-button')) close()
    }
    const onKey = ({ key }: KeyboardEvent) => key === 'Escape' && close()
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [])
  const percent = Math.round(Math.min(1, solidHands) * 100)
  return (
    <div className="box view-window" role="group" aria-label="How the table looks">
      <label className="fan-size">
        <span>Hands</span>
        <input type="range" min={LEAST_SOLID * 100} max={100} step={5} value={percent} aria-valuetext={`${percent}% solid`} onChange={(event) => updateSettings({ solidHands: Number(event.target.value) / 100 })} />
      </label>
      <Row label="Sky" name="skyShows" />
      <Row label="Planets" name="planets" />
      {/* On a computer the fan has its own slider on the table */}
      {shape !== 'computer' && <FanSize shape={shape} />}
    </div>
  )
}
