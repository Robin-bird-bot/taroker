import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Game } from '../../data'
import { onBoard } from '../../profile/bounties'
import type { Answer } from '../../profile/profile'
import { burst } from '../feel/particles'
import { begin, drop, frames, hold, level, mix, move, nap, soft } from '../feel/run'
import { middle } from '../feel/stage'
import { kick } from '../feel/moves'
import { sound } from '../feel/sound'
import { PixelPicture } from '../table/PixelPicture'
import { useEarnedAlone } from './alone'
import { useProfile } from './store'
import { Tickets } from './Tickets'

/** What the game on the table has earned. Null as long as it goes on. */
export const EarnedHere = createContext<Answer | null>(null)
export function EarnedAlone({ slot, children }: { slot: Game | 'tournament'; children: ReactNode }) {
  return <EarnedHere value={useEarnedAlone(slot)}>{children}</EarnedHere>
}

/** The words of a last screen are read first. */
const WAIT = 1900
/** At most so many tickets fly, however many there are. */
const MOST = 8

/** On the last screen of a game: the tickets fly into the balance, and the bounties it has finished are named. */
export function Earned() {
  const answer = useContext(EarnedHere)
  const { tickets, board, weekly } = useProfile()
  if (!answer) return null
  const { finish = 0, win = 0, rival = 0, bounties = 0 } = answer.tickets ?? {}
  const amount = finish + win + rival + bounties
  const done = [weekly, board].flatMap(onBoard).filter(({ id }) => answer.done?.includes(id))
  if (!amount && done.length === 0) return null
  return <Shown amount={amount} tickets={tickets} done={done.map(({ text }) => text)} />
}

/** Amounts that were seen to fly already, so that turning the phone or another last screen does not repeat it. */
const seen = new WeakSet<Answer>()

function Shown({ amount, tickets, done }: { amount: number; tickets: number; done: string[] }) {
  const answer = useContext(EarnedHere)!
  const box = useRef<HTMLDivElement>(null)
  const [missing, setMissing] = useState(() => (level() && !seen.has(answer) ? amount : 0))
  useEffect(() => {
    if (!missing) return
    let isHere = true
    const fly = async () => {
      await nap(WAIT)
      const from = box.current?.querySelector('.earned-more')
      const to = box.current?.querySelector('.mine')
      if (!isHere || !from || !to) return
      seen.add(answer)
      const many = Math.min(MOST, Math.max(1, Math.round(amount / 5)))
      await Promise.all(Array.from({ length: many }, async (_, i) => {
        await nap(i * 70)
        if (!isHere) return
        const picture = to.querySelector('.pixel-picture')!
        const ticket = hold(document.createElement('div'))
        ticket.className = 'ticket-fly'
        const { width, height } = picture.getBoundingClientRect()
        ticket.style.cssText = `width:${width}px;height:${height}px`
        ticket.append(picture.cloneNode(true))
        const [x, y] = middle(from)
        const [atX, atY] = middle(picture)
        const lift = 30 + i * 6
        await move(ticket, frames((k) => ({ transform: `translate(${mix(x, atX, soft(k)) - width / 2}px, ${mix(y, atY, soft(k)) - Math.sin(k * Math.PI) * lift - height / 2}px)` })), 430, { fill: 'both' }).finished.catch(() => {})
        drop(ticket)
        if (!isHere) return
        sound.coin()
        kick(to, 1.08)
        setMissing(Math.round(amount * (1 - (i + 1) / many)))
      }))
      if (isHere) burst(middle(to), { n: 16, colors: ['#ffd36a', '#fff6d8', '#f2b632'], speed: 2.4, up: 1, life: 28, spread: to.getBoundingClientRect().width / 2 })
    }
    begin(fly())
    return () => {
      isHere = false
      seen.add(answer)
    }
    // Once for each game.
  }, [])
  return (
    <div ref={box} className="earned">
      {amount > 0 && <span className="earned-more"><Tickets count={amount} /></span>}
      <Tickets count={tickets - missing} isMine />
      {done.length > 0 && (
        <ul>
          {done.map((text) => (
            <li key={text}>
              <PixelPicture name="check" />
              {text}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
