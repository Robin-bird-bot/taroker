import { useEffect, useRef } from 'react'
import { canvasSize, fitCanvas } from '../../feel/canvas'
import { level } from '../../feel/run'
import { fetchPictures } from '../../feel/shapes'
import { circleSpot } from './alone'
import { circleTime, magicCircle } from './magicCircle'
import { rows } from './table'

/** Keeps the High Priestess's circle turning behind her cards for as long as you are picking. */
export function TurningCircle() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const element = canvas.current
    if (!element || !level()) return
    fetchPictures()
    const cx = element.getContext('2d')!
    let frame = 0
    const draw = () => {
      fitCanvas()
      const { width, height } = canvasSize()
      if (element.width !== width || element.height !== height) Object.assign(element, { width, height })
      cx.clearRect(0, 0, width, height)
      magicCircle(cx, { ...circleSpot(), wide: rows(1, 3).wide }, circleTime())
      frame = requestAnimationFrame(draw)
    }
    // Drawn once at once, so it never blinks when the show hands over.
    draw()
    return () => cancelAnimationFrame(frame)
  }, [])
  return <canvas ref={canvas} className="behind" />
}
