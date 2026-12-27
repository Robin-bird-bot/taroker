import { useLayoutEffect, useRef } from 'react'
import { keepAlive, LIVE_SIZE, type LiveKind } from './live'
import './pixels.css'

/** A small picture that never stands still. It fills whatever it is put in. */
export function LivePicture({ kind, className = '' }: { kind: LiveKind; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => keepAlive(canvas.current!, kind), [kind])
  const [width, height] = LIVE_SIZE[kind]
  return <canvas ref={canvas} className={`px live ${className}`} width={width} height={height} aria-hidden="true" />
}
