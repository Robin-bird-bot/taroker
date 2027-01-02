import { useEffect, useState, type CSSProperties } from 'react'
import { GAME_INFO, type Game } from '../../data'
import { bountiesOf, isDone } from '../../profile/bounties'
import { asset } from '../assets'
import { Night, PageBox, TINTS } from '../door/Night'
import { burst } from '../feel/particles'
import { sound } from '../feel/sound'
import { goBack } from '../router'
import { tellRounds } from './alone'
import { tellServer, useProfile } from './store'
import { Tickets } from './Tickets'

/** How each note hangs, in degrees. */
const TURNS = [-1.6, 1.1, 0.8, -1.2, 1.5, -0.7]
const LEVELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }

/** How long it is until midnight on this device. */
export function useTimeToMidnight(): string {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(timer)
  }, [])
  const left = Math.ceil((new Date(now).setHours(24, 0, 0, 0) - now) / 60_000)
  return left >= 60 ? `${Math.floor(left / 60)} h ${left % 60} min` : `${left} min`
}

/** Six notes on a wooden board: what to do today, in both games. */
export function Bounties({ game }: { game: Game }) {
  const { board, tickets } = useProfile()
  const back = () => goBack({ screen: 'game', game })
  const left = useTimeToMidnight()
  return (
    <Night title="Bounty Board" game={game} onBack={back}>
      {() => (
        <PageBox name="Bounty Board" color={TINTS[game]} className="bounty-box" onBack={back} right={<Tickets count={tickets} isMine />}>
          <div className="bounty-board">
            {bountiesOf(board.day).map((bounty, i) => {
              const { id, level, text, times, pay } = bounty
              const so = board.counts[id] ?? 0
              const isPaid = board.paid.includes(id)
              return (
                <article key={id} className={`bounty ${level} ${isPaid ? 'paid' : ''}`} style={{ '--turn': `${TURNS[i]}deg` } as CSSProperties}>
                  <i />
                  <span className="bounty-level">{LEVELS[level]}</span>
                  <img className="px" src={asset(`art/menu/title-${bounty.game}.png`)} alt={GAME_INFO[bounty.game].name} />
                  <p>{text}</p>
                  <div className="bounty-foot">
                    {isPaid ? (
                      <span className="bounty-stamp">Paid</span>
                    ) : isDone(board, bounty) ? (
                      <button
                        onClick={({ currentTarget }) => {
                          const { left, top, width } = currentTarget.getBoundingClientRect()
                          tellRounds()
                          tellServer({ do: 'collect', bounty: id, day: board.day })
                          sound.coin()
                          sound.star(3, 5)
                          burst([left + width / 2, top], { n: 30, colors: ['#ffd36a', '#fff6d8', '#f2b632'], speed: 3, up: 1.6, life: 34, spread: width * 0.6 })
                        }}
                      >
                        Collect <Tickets count={pay} />
                      </button>
                    ) : (
                      <>
                        {times > 1 && (
                          <span className="bounty-far">
                            <i style={{ width: `${(so / times) * 100}%` }} />
                            <em>
                              {so} / {times}
                            </em>
                          </span>
                        )}
                        <Tickets count={pay} />
                      </>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
          <p className="bounty-new">New bounties in {left}</p>
        </PageBox>
      )}
    </Night>
  )
}
