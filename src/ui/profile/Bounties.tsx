import { useEffect, type CSSProperties } from 'react'
import { GAME_INFO, type Game } from '../../data'
import { isDone, onBoard, type Board } from '../../profile/bounties'
import { asset } from '../assets'
import { Night, PageBox, TINTS } from '../door/Night'
import { burst } from '../feel/particles'
import { sound } from '../feel/sound'
import { goBack } from '../router'
import { tellRounds } from './alone'
import { useTimeToMidnight, useTimeToSunday } from './day'
import { tellServer, useProfile } from './store'
import { Tickets } from './Tickets'

/** How each note hangs, in degrees. */
const TURNS = [-1.6, 1.1, 0.8, -1.2, 1.5, -0.7]
const LEVELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard', weekly: 'Weekly' }

/** A wooden board with notes on it: what to do, how far it is, and what it pays. */
function Notes({ board }: { board: Board }) {
  return (
    <div className={`bounty-board ${board.isWeek ? 'of-week' : ''}`}>
      {onBoard(board).map((bounty, i) => {
        const { id, level, text, times, pay } = bounty
        const so = board.counts[id] ?? 0
        return (
          <article key={id} className={`bounty ${level} ${board.paid.includes(id) ? 'paid' : ''}`} style={{ '--turn': `${TURNS[i] * (board.isWeek ? 0.6 : 1)}deg` } as CSSProperties}>
            <i />
            <span className="bounty-level">{LEVELS[level]}</span>
            <img className="px" src={asset(`art/menu/title-${bounty.game}.png`)} alt={GAME_INFO[bounty.game].name} />
            <p>{text}</p>
            <div className="bounty-foot">
              {board.paid.includes(id) ? (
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
                        {so.toLocaleString('en-US')} / {times.toLocaleString('en-US')}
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
  )
}

/** Two boards: what to do this week, and today, in both games. */
export function Bounties({ game }: { game: Game }) {
  const { board, weekly, tickets, looked } = useProfile()
  const back = () => goBack({ screen: 'game', game })
  const [toMidnight, toSunday] = [useTimeToMidnight(), useTimeToSunday()]
  const isNew = looked.bounties < board.day
  useEffect(() => {
    if (isNew) tellServer({ do: 'looked', at: 'bounties', day: board.day })
  }, [isNew, board.day])
  return (
    <Night title="Bounty Board" game={game} onBack={back}>
      {() => (
        <PageBox name="Bounty Board" color={TINTS[game]} className="bounty-box" onBack={back} right={<Tickets count={tickets} isMine />}>
          <div className="bounty-boards">
            <Notes board={weekly} />
            <p className="bounty-new">New weeklies in {toSunday}</p>
            <Notes board={board} />
            <p className="bounty-new">New bounties in {toMidnight}</p>
          </div>
        </PageBox>
      )}
    </Night>
  )
}
