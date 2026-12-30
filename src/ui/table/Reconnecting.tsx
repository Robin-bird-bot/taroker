import { PixelPicture } from './PixelPicture'
import { screenFor, screenStyle } from './screen'
import './reconnecting.css'

/** Over everything while there is no connection to the room. It comes a moment late, so that a short gap goes unnoticed. */
export function Reconnecting() {
  const { width: _, ...size } = screenStyle(screenFor(window.innerWidth, window.innerHeight))
  return (
    <div className="reconnecting" role="alertdialog" aria-label="Reconnecting" style={size}>
      <div className="box">
        <PixelPicture name="plug" />
        Reconnecting
        <div className="dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      </div>
    </div>
  )
}
