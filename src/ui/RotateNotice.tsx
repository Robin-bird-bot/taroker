import { Lettering } from './Lettering'

/** Covers the screen while a phone is held upright. When it shows is decided in theme.css. */
export function RotateNotice() {
  return (
    <div className="rotate" role="alert">
      <svg viewBox="0 0 34 20" shapeRendering="crispEdges" aria-hidden="true">
        <path fill="currentColor" d="M2 0h30v1h1v1h1v16h-1v1h-1v1H2v-1H1v-1H0V2h1V1h1zM6 2v16h22V2zM2 8v4h2V8z" />
      </svg>
      <div>
        <Lettering parts={['ui/turn-your-phone']} label="Turn your phone" />
        <Lettering parts={['ui/sideways']} label="sideways" />
      </div>
      <p>If nothing happens, switch off rotation lock.</p>
    </div>
  )
}
