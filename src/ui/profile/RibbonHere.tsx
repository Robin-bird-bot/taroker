import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { GAME_INFO } from '../../data'
import { nameOf, NEWCOMER } from '../../engine/people'
import { Dyed } from '../feel/dyes/Dyed'
import { lineOf } from '../feel/dyes/dyes'
import { level } from '../feel/run'
import { sound } from '../feel/sound'
import { onlineNow } from '../online'
import { go } from '../router'
import { Portrait } from '../table/Portrait'
import { freeSpot, nextRibbon, useRibbon, type Ribbon } from './ribbon'
import './friends.css'

/** An invitation has to be read and tapped. */
const STAYS = { online: 4_000, invite: 10_000 }

/** What lies at the top of every screen when a friend comes online. In the code of the prototype it is `palUp`. */
export function RibbonHere() {
  const ribbon = useRibbon()
  return ribbon && createPortal(
    <div role="status">
      <Inside key={`${ribbon.at} ${ribbon.from.username}`} ribbon={ribbon} />
    </div>,
    document.body,
  )
}
function Inside({ ribbon }: { ribbon: Ribbon }) {
  const { kind, from } = ribbon
  const box = useRef<HTMLButtonElement>(null)
  const isGone = useRef(false)
  const close = () => {
    if (isGone.current) return
    isGone.current = true
    nextRibbon()
  }
  useLayoutEffect(() => {
    const element = box.current!
    const { width, height, top } = element.getBoundingClientRect()
    const boxes = (names: string) => [...document.querySelectorAll(names)].filter((each) => each !== element).map((each) => each.getBoundingClientRect())
    element.style.left = `${Math.round(freeSpot({ width, height, top }, innerWidth, boxes('.card, .pile, .card-back'), boxes('button')))}px`
    if (level()) element.animate([{ translate: '0 -110%' }, { translate: '0 0' }], { duration: 260, easing: 'steps(7)' })
  }, [])
  useEffect(() => {
    sound.pick(5)
    const second = setTimeout(() => sound.pick(8), 110)
    const end = setTimeout(() => {
      if (!level() || !box.current) return close()
      const out = box.current.animate([{ translate: '0 0' }, { translate: '0 -110%' }], { duration: 220, easing: 'steps(6)', fill: 'forwards' })
      out.onfinish = out.oncancel = close
    }, STAYS[kind])
    return () => {
      clearTimeout(second)
      clearTimeout(end)
    }
  }, [])
  const person = from.face ?? NEWCOMER
  return (
    <button
      ref={box}
      className="friend-ribbon"
      style={{ '--c': lineOf(person) } as CSSProperties}
      onClick={() => {
        close()
        // Nobody leaves a game with others by mistake.
        if (kind !== 'invite' || onlineNow()?.news?.isPlaying) return
        sound.pick(6)
        go({ screen: 'room', id: ribbon.room })
      }}
    >
      <Portrait person={person} />
      <span>
        <b>
          <Dyed of={person}>{from.face ? nameOf(person) : `@${from.username}`}</Dyed>
        </b>
        <i>{kind === 'online' ? 'is online' : `invites you to ${GAME_INFO[ribbon.game].name}`}</i>
      </span>
      {kind === 'invite' && <em>Join</em>}
    </button>
  )
}
