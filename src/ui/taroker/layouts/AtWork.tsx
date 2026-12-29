import { useEffect, useLayoutEffect, useRef } from 'react'
import { Card } from '../../cards/Card'
import { kick } from '../../feel/moves'
import { level, move } from '../../feel/run'
import type { Screen } from '../../table/screen'
import type { Worker } from '../choices'
import type { Box } from './altarPlaces'
import { windowPlace, windowWidth } from './columns'
import { skyArt } from '../pieces'
import { RitualItem } from './Rituals'

const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`

/** Its picture, its name and what to choose. At the top of a list of Rituals, or in a window of its own. */
export function AtWorkHead({ ritual, tarot, sky, name, wants }: Worker) {
  return (
    <div className="at-work">
      <span className={`at-work-item ${tarot ? 'tall' : ''}`}>
        {ritual && <RitualItem ritual={ritual} glows />}
        {tarot && <Card item={tarot} game="taroker" showText={false} decorative />}
        {sky?.figure && <img src={skyArt(sky.figure)} alt="" />}
      </span>
      <p>
        <b>{name}</b>
        {wants}
      </p>
    </div>
  )
}

/** The window. It stands where it covers none of what there is to choose from, and lets every click through. `avoid` says where those are, in units. */
export function AtWork({ worker, screen, avoid }: { worker: Worker; screen: Screen; avoid: () => Box[] }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const { style, offsetHeight } = box.current!
    style.top = u(windowPlace(screen, offsetHeight / screen.u, avoid()))
  })
  useEffect(() => {
    if (level()) move(box.current!, [{ opacity: 0, translate: '0 -40%', scale: 0.9 }, { opacity: 1, translate: '0 0', scale: 1 }], 190, { easing: 'steps(6)' })
  }, [])
  // It nods when it wants something, and again when it wants the next thing.
  useEffect(() => {
    const picture = box.current!.querySelector('.at-work-item')
    if (level() && picture) kick(picture, 1.2, 260)
  }, [worker.wants])
  const wide = windowWidth(screen)
  return (
    <div ref={box} className="box at-work-window" role="status" style={{ width: u(wide), left: u((screen.width - wide) / 2) }}>
      <AtWorkHead {...worker} />
    </div>
  )
}
