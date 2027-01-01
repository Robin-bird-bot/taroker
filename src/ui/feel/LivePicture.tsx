import { useLayoutEffect, useRef } from 'react'
import { filmOf, keepAlive, type Film, type LiveKind } from './live'
import './pixels.css'

/** A small picture that never stands still. It fills whatever it is put in. */
export function LivePicture({ kind, className = '' }: { kind: LiveKind | Film; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const film = filmOf(kind)
  useLayoutEffect(() => keepAlive(canvas.current!, film), [film])
  const [width, height] = film.size
  return <canvas ref={canvas} className={`px live ${className}`} width={width} height={height} aria-hidden="true" />
}
