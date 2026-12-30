import { memo, useEffect, useEffectEvent, useMemo, useState, type CSSProperties, type RefObject } from 'react'
import type { Pair } from '../../../games/warot/pairs'
import type { TarotId } from '../../../games/warot/state'
import type { TournamentView } from '../../../games/warot/tournament'
import { nameOf } from '../../../engine/people'
import { Card } from '../../cards/Card'
import { sound } from '../../feel/sound'
import { level } from '../../feel/run'
import type { OnTable } from '../../online'
import { COLORS, useEveryone, type Guest } from '../../table/people'
import { PixelPicture } from '../../table/PixelPicture'
import { Portrait } from '../../table/Portrait'
import type { Screen, Shape } from '../../table/screen'
import { useShow } from '../../table/useShow'
import { tarotInfo, tarotName } from '../info'
import { TarotCard } from '../pieces/TarotCard'
import { Shown } from '../Shown'
import { boardBefore, boardOf, type BoardInfo, type LastSeen } from './boardData'
import { playBoard } from './playBoard'
import './board.css'

/** How many Tarots somebody can have. */
const PLACES = 3
/** In u: how high the heading and what is below the rows are, the highest a row can be, and what is between two of them. */
const SIZES: Record<Shape, { head: number; foot: number; most: number; gap: number }> = {
  computer: { head: 15.5, foot: 20, most: 13.6, gap: 2.4 },
  sideways: { head: 6.6, foot: 10.4, most: 8.2, gap: 1.7 },
  upright: { head: 12.5, foot: 23, most: 18.6, gap: 2 },
}
/** Below this height an upright screen has no room for everything, so what is under the rows gets smaller. */
const SHORT = 100
/** Names longer than this get smaller. */
const LONGEST: Record<Shape, number> = { computer: 14, sideways: 16, upright: 8.5 }

export function boardSizes({ shape, height }: Screen, count: number) {
  const isShort = shape === 'upright' && height < SHORT && count > 3
  const { head, foot, most, gap } = isShort ? { head: 9.5, foot: 15.5, most: 18.6, gap: 1.7 } : SIZES[shape]
  const free = height - head - foot
  const tall = Math.min(most, free / count - gap)
  return { isShort, tall, step: tall + gap, top: head + Math.max(0, free - count * (tall + gap)) * 0.3, tarot: (shape === 'upright' ? Math.min(9.2, tall - 8.2) : tall - (shape === 'computer' ? 1.8 : 1.2)) / 1.65 }
}

interface Props {
  view: TournamentView
  sight: OnTable['sight']
  screen: Screen
  /** What this player saw on it last. It is kept up to date here. */
  last: RefObject<LastSeen | null>
  isCovered: boolean
  /** The head to head is already sliding in over it. */
  isLeft: boolean
  /** On to the head to head, or back to the room. */
  onGoOn: () => void
  onMenu: () => void
}

/**
 * The board of a tournament: everybody in order, with rounds won, cards left and Tarots, and below them who meets whom.
 * It comes before every head to head, and while others are still playing it shows how they are doing.
 */
export function Board({ view, sight, screen, last, isCovered, isLeft, onGoOn, onMenu }: Props) {
  const people = useEveryone()
  const { you } = view
  // Before your own round it stands still, even if the others have begun theirs already.
  const fresh = JSON.stringify(boardOf(view))
  const [still, setStill] = useState({ round: 0, text: '' })
  const isStill = view.stage === 'meeting'
  if (isStill && still.round !== view.round) setStill({ round: view.round, text: fresh })
  const text = isStill && still.round === view.round ? still.text : fresh
  // And it only moves when something on it is different.
  const latest = useMemo(() => JSON.parse(text) as BoardInfo, [text])
  const { view: board, busy } = useShow(latest, playBoard, { before: () => boardBefore(latest, last.current) })
  useEffect(() => {
    last.current = board.rows.map(({ wins, cards }) => ({ wins, cards }))
  }, [board, last])

  const isArmed = !busy && board.stage !== 'waiting'
  const goOn = useEffectEvent(() => {
    if (!isArmed || isCovered) return
    sound.ready(2)
    onGoOn()
  })
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if ((event.key !== 'Enter' && event.key !== ' ') || event.repeat || (event.target instanceof Element && event.target.closest('button'))) return
      event.preventDefault()
      goOn()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])

  return (
    <>
      <Picture board={board} you={you} people={people} screen={screen} isArmed={isArmed && !isLeft} onGoOn={() => goOn()} onMenu={onMenu} />
      {!isLeft && <Shown sight={sight} isBusy={busy} />}
    </>
  )
}

interface PictureProps {
  board: BoardInfo
  you: number
  people: Everyone
  screen: Screen
  /** Everything has been seen, so a click counts. */
  isArmed: boolean
  onGoOn: () => void
  onMenu: () => void
}
/** The board itself, at one moment. */
export function Picture({ board, you, people, screen, isArmed, onGoOn, onMenu }: PictureProps) {
  const { shape } = screen
  const { isShort, tall, step, top, tarot } = boardSizes(screen, board.rows.length)
  const name = (seat: number) => (seat === you ? 'You' : nameOf(people[seat]))
  const { champion } = board
  const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  return (
    // Anywhere on it goes on, as at the end of a round.
    <div className={`board ${shape} ${isShort ? 'short' : ''} ${isArmed ? 'armed' : ''}`} role="dialog" aria-label="Tournament" onClick={onGoOn}>
      <h2>{board.stage !== 'over' ? `Round ${board.round}` : champion === null ? 'A draw' : `${name(champion)} won`}</h2>
      <ol className="board-rows">
        {/* By seat, so that a row can move to another place. */}
        {board.rows.map(({ wins, cards, tarots, isPlaying, isOut }, seat) => {
          const place = board.order.indexOf(seat)
          const person: Guest | undefined = people[seat] && { away: null, ...people[seat] }
          if (!person) return null
          return (
            <li
              key={seat}
              data-row={seat}
              className={['board-row', seat === you && 'mine', isOut && 'out', isPlaying && 'plays', seat === champion && 'won'].filter(Boolean).join(' ')}
              style={{ '--own': COLORS[person.color], '--tall': tall.toFixed(2), '--tarot': tarot.toFixed(2), '--fits': Math.min(1, LONGEST[shape] / name(seat).length).toFixed(2), top: `calc(${(top + place * step).toFixed(2)} * var(--u))`, transition: level() ? undefined : 'none' } as CSSProperties}
              aria-label={`${place + 1}. ${name(seat)}: ${wins} rounds won, ${cards} cards left${isOut ? ', out' : ''}${isPlaying ? ', still playing' : ''}. ${tarots.map(tarotName).join(', ')}`}
            >
              <b className="board-place">{place + 1}</b>
              <Portrait person={person} />
              <b className="board-name">
                {seat === champion && <PixelPicture name="crown" />}
                <span>{name(seat)}</span>
                {/* Whoever is out may leave without anybody noticing. */}
                {person.away && !isOut && <PixelPicture name={person.away === 'lost' ? 'plug' : 'chip'} label={person.away === 'lost' ? 'No connection' : 'The computer plays for them'} />}
              </b>
              <span className="board-wins">
                <b data-number="wins">{wins}</b>
                <small>Wins</small>
              </span>
              <span className="board-cards">
                <i>
                  <Card item={{ kind: 'back', id: 'back', of: 'playing', owner: person.color }} game="warot" decorative />
                </i>
                <b data-number="cards">{cards}</b>
                <small>Cards</small>
              </span>
              {isOut ? <b className="board-out">Out</b> : <Tarots ids={tarots.join(' ')} />}
            </li>
          )
        })}
      </ol>
      <div className="board-foot">
        {(board.pairs.length > 0 || board.rests !== null) && (
          <div className="meets">
            {board.pairs.map(({ seats, isPlaying }) => (
              <Meets key={seats.join()} seats={seats} isMine={seats[0] === you} isPlaying={isPlaying} people={people} name={name} />
            ))}
            {board.rests !== null && (
              <span className="meet">
                <Someone seat={board.rests} people={people} name={name} />
                <em>{board.rests === you ? 'rest' : 'rests'}</em>
              </span>
            )}
          </div>
        )}
        <div className="board-goes">{isArmed && <button className="duel-go">{isTouch ? 'Tap' : 'Click'} to continue</button>}</div>
      </div>
      <button
        className="tb quiet board-menu"
        onClick={(event) => {
          event.stopPropagation()
          onMenu()
        }}
      >
        Menu
      </button>
    </div>
  )
}

/** The numbers beside them change often, and the cards do not. */
const Tarots = memo(({ ids }: { ids: string }) => {
  const own = ids.split(' ').filter(Boolean) as TarotId[]
  return (
    <span className="board-tarots">
      {Array.from({ length: PLACES }, (_, i) => (
        <i key={i} className={own[i] ? '' : 'none'}>
          {own[i] && <TarotCard tarot={{ ...tarotInfo({ id: own[i], perks: [] }), slots: [] }} />}
        </i>
      ))}
    </span>
  )
})

type Everyone = ReturnType<typeof useEveryone>
function Someone({ seat, people, name }: { seat: number; people: Everyone; name: (seat: number) => string }) {
  const person = people[seat]
  return (
    person && (
      <span className="someone" style={{ '--own': COLORS[person.color] } as CSSProperties}>
        <Portrait person={person} />
        <b>{name(seat)}</b>
      </span>
    )
  )
}
function Meets({ seats: [one, two], isMine, isPlaying, ...shared }: { seats: Pair; isMine: boolean; isPlaying: boolean; people: Everyone; name: (seat: number) => string }) {
  return (
    <span className={`meet ${isMine ? 'mine' : ''} ${isPlaying ? 'plays' : ''}`}>
      <Someone seat={one} {...shared} />
      <i>vs</i>
      <Someone seat={two} {...shared} />
    </span>
  )
}
