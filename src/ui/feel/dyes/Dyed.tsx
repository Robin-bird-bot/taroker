import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import type { Person } from '../../../engine/people'
import { useSettings } from '../../settings'
import { level } from '../run'
import { living } from '../texture'
import { drawAround, FIELD, isInFront } from './around'
import { BANNER, hangBanner } from './banner'
import { dyeOf, lineOf, lookOf, plainOf, shadesOf, type Dye } from './dyes'
import { hasEyesOn, isOnBody, liesOnTop } from './eyes'
import { coatClass, dyeClass, eyesClass } from './wardrobe'
import './dyes.css'

/* The pieces that wear a special colour: names, and what lies over, around and behind a character. */

/** Whether anything may move. Otherwise every special colour stands still in its plain one. */
export function useMotion(): boolean {
  useSettings()
  return level() > 0
}

/** The name of somebody in its special colour, if it has one. Everything else about it comes from around it. `edged`: with a dark line all around, over pictures. */
export function Dyed({ of, by = of && dyeOf(of), edged, children }: { of?: Pick<Person, 'special' | 'color'>; by?: Dye; edged?: boolean; children: ReactNode }) {
  const moves = useMotion()
  if (!by) return <>{children}</>
  if (!moves) return <span style={{ color: plainOf(by) }}>{children}</span>
  return <span className={`dyed ${edged ? 'edged' : ''} ${dyeClass(by)}`}>{children}</span>
}

/** A part of a picture in a moving colour. `part`: that part in white, as the address of a picture. */
export const Coat = ({ dye, part, on }: { dye: Dye; part: string; on: 'folk' | 'square' }) => <span className={`coat on-${on} ${coatClass(dye)}`} style={{ '--part': `url("${part}")` } as CSSProperties} />
/** The same as a small square to choose from. */
export function Swatch({ dye, shade }: { dye: Dye; shade?: string }) {
  const moves = useMotion()
  const { shade: usual = 4 } = lookOf(dye)
  return (
    <span className="swatch" style={{ background: shade ?? shadesOf(dye)[usual].color }}>
      {moves && <span className={`coat on-button ${coatClass(dye)}`} />}
    </span>
  )
}

/** The eyes on one layer of a character, or on the square picture. */
export function DyedEyes({ dye, character, layer }: { dye: Dye; character: number; layer: number | 'square' }) {
  if (!hasEyesOn(dye, character, layer) || (layer !== 'square' && liesOnTop(dye, character))) return null
  return <span className={`gaze ${eyesClass(dye, character, layer)}`} />
}
/** Those that lie over everything else of a character. */
export function EyesOnTop({ dye, character }: { dye: Dye; character: number }) {
  const layer = isOnBody(character) ? 0 : 1
  if (!liesOnTop(dye, character) || !hasEyesOn(dye, character, layer)) return null
  return <span className={`gaze ${layer ? 'with-head' : ''} ${eyesClass(dye, character, layer)}`} />
}

/** So many pictures a second. */
const RATE = 14
/** What moves around a character. It lies in the same box as the character, behind them or in front. */
export function Around({ dye, character, place, isUncrowned = false }: { dye: Dye; character: number; place: 'behind' | 'front'; isUncrowned?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const isShown = place === 'behind' || isInFront(dye)
  useLayoutEffect(() => {
    if (!isShown) return
    const pen = canvas.current!.getContext('2d')!
    return living(RATE, () => void drawAround(pen, dye, character, performance.now() / 1000, place, isUncrowned))
  }, [dye, character, place, isShown, isUncrowned])
  return isShown ? <canvas ref={canvas} className="aura" width={FIELD.wide} height={FIELD.tall} aria-hidden="true" /> : null
}

/** The banner of somebody, in their special colour or in the colour they play in. */
export function Banner({ person }: { person: Pick<Person, 'special' | 'color'> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const moves = useMotion()
  const dye = moves ? dyeOf(person) : undefined
  const color = lineOf(person)
  useLayoutEffect(() => hangBanner(canvas.current!, color, dye), [color, dye])
  return <canvas ref={canvas} className="own-banner" width={BANNER.wide} height={BANNER.tall} aria-hidden="true" />
}
