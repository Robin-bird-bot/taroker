import type { CSSProperties } from 'react'
import { updateSettings, useSettings } from '../settings'
import { BIGGEST } from './fanLayout'
import type { Shape } from './screen'

/** How big the raised fan is. On a computer it sits on the table, on a phone in the settings. */
export function FanSize({ shape, style }: { shape: Shape; style?: CSSProperties }) {
  const { fanSize } = useSettings()
  const most = BIGGEST[shape]
  return (
    <label className="fan-size" style={style}>
      <span>Fan size</span>
      <input type="range" min={1} max={most} step={0.05} value={Math.min(most, fanSize)} onChange={(event) => updateSettings({ fanSize: Number(event.target.value) })} />
    </label>
  )
}
