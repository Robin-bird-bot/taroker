import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Mood, Reaction } from '../../engine/reactions'
import { level } from '../feel/run'
import { sound } from '../feel/sound'
import { useSettings } from '../settings'
import { PixelPicture, type PictureName } from './PixelPicture'
import { heard, useSaid } from './reacting'
import type { Screen } from './screen'
import { staysFor } from './staysFor'
import './reactions.css'

const PICTURES: Record<Mood, [PictureName, color: string]> = {
  lost: ['rage', '#e0402e'], scared: ['sweat', '#3a8ee0'], kill: ['skull', '#3a3040'], win: ['heart', '#e8447a'], lose: ['rage', '#e0402e'],
  big: ['flash', '#d8930e'], think: ['dots', '#3a3040'], shock: ['bang', '#e0402e'], smug: ['smirk', '#3a3040'], seen: ['stare', '#3a3040'],
}
/** From the edges of the screen, in pixels. */
const EDGE = 6

interface Props {
  screen: Screen
  /** Something else is being shown, or lies over the table. Then nothing new is said, but what was said stays. */
  isBusy: boolean
  /** The picture of whoever sits at this place. */
  spot: (at: number) => Element | null
  /** To the left of the face, where there is room. Otherwise below it. */
  isBeside?: boolean
}
/**
 * The small bubble in which a computer player says something. It never catches a click. Once it is there it stays for its
 * whole time, whatever happens on the table meanwhile, and only then somebody can say something else.
 */
export function Reactions({ screen, isBusy, spot, isBeside = false }: Props) {
  const { botTalk } = useSettings()
  const said = useSaid()
  const [now, setNow] = useState<Reaction | null>(null)
  useLayoutEffect(() => {
    if (!said || isBusy || now) return
    const next = heard()
    if (next && botTalk !== 'off') setNow(next)
  }, [said, isBusy, botTalk, now])
  const words = botTalk === 'both' ? (now?.text ?? '') : ''
  useLayoutEffect(() => {
    if (!now) return
    const timer = window.setTimeout(() => setNow(null), staysFor(words))
    return () => window.clearTimeout(timer)
  }, [now, words])
  return now && <Bubble key={`${now.at} ${now.mood} ${now.text}`} screen={screen} reaction={now} words={words} face={spot(now.at)} isBeside={isBeside} />
}

function Bubble({ screen, reaction, words, face, isBeside }: { screen: Screen; reaction: Reaction; words: string; face: Element | null; isBeside: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ left: number; top: number; side: 'left' | 'below' } | null>(null)
  useLayoutEffect(() => sound.pop(2), [])
  useLayoutEffect(() => {
    if (!face || !box.current) return
    const { left, top, width, height } = face.getBoundingClientRect()
    const { offsetWidth, offsetHeight } = box.current
    const x = left + width * 0.22 - offsetWidth
    if (isBeside && x > EDGE) setPlace({ left: x, top: Math.max(EDGE, top + height * 0.34), side: 'left' })
    else setPlace({ left: Math.max(EDGE, Math.min(innerWidth - offsetWidth - EDGE, left + width * 0.5 - offsetWidth * 0.3)), top: Math.min(innerHeight - offsetHeight - EDGE, top + height * 0.8), side: 'below' })
  }, [face, isBeside, screen])
  const [picture, color] = PICTURES[reaction.mood]
  return (
    <div ref={box} className={`reaction ${place?.side ?? ''} ${level() ? 'moves' : ''}`} style={{ '--u': `${screen.u}px`, '--f': `${screen.f}px`, '--c': color, left: place?.left ?? 0, top: place?.top ?? 0, visibility: place ? undefined : 'hidden' } as CSSProperties} aria-live="polite">
      <PixelPicture name={picture} />
      {words && <span>{words}</span>}
    </div>
  )
}
