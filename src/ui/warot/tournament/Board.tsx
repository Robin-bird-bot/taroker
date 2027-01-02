import { memo, useEffect, useEffectEvent, useMemo, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { WATCHER } from '../../../engine/turns'
import type { OwnedTarot } from '../../../games/warot/state'
import type { TournamentView } from '../../../games/warot/tournament'
import { isReaper, nameOf } from '../../../engine/people'
import { Card } from '../../cards/Card'
import { OwnedBy } from '../../cards/worn'
import { Dyed } from '../../feel/dyes/Dyed'
import { sound } from '../../feel/sound'
import { level } from '../../feel/run'
import { COLORS, THE_REAPER, useEveryone, type Guest } from '../../table/people'
import { Earned } from '../../profile/Earned'
import { PixelPicture } from '../../table/PixelPicture'
import { Portrait } from '../../table/Portrait'
import type { Screen, Shape } from '../../table/screen'
import { useShow } from '../../table/useShow'
import { PerkScreen } from '../between/PerkScreen'
import { perkTitle, tarotInfo, tarotName } from '../info'
import { Doing } from '../pieces/Doing'
import { SlotPicture } from '../pieces/Perk'
import { TarotCard } from '../pieces/TarotCard'
import type { Rest } from '../Playing'
import { boardBefore, boardOf, type BoardInfo, type BoardPair, type LastSeen } from './boardData'
import { playBoard } from './playBoard'
import './board.css'

/** How many Tarots somebody can have. */
const PLACES = 3
/** In u: how high the heading and what is below the rows are, the highest a row can be, and what is between two of them. */
const SIZES: Record<Shape, { head: number; foot: number; most: number; gap: number }> = {
  computer: { head: 14, foot: 20, most: 13.6, gap: 2.4 },
  sideways: { head: 6.6, foot: 10.4, most: 8.2, gap: 1.7 },
  upright: { head: 12.5, foot: 23, most: 19.6, gap: 2 },
}
/** With five players the rows are lower, and there is less around them. */
const FIVE: typeof SIZES = {
  computer: { head: 11, foot: 18.5, most: 13.6, gap: 2 },
  sideways: { head: 6.6, foot: 9.6, most: 8.2, gap: 1.6 },
  upright: { head: 12.5, foot: 17, most: 19.6, gap: 1.6 },
}
/** From six players on they are lower still, and a phone has no room for perks. Held sideways it has two columns. */
const EIGHT: typeof SIZES = {
  computer: { head: 11, foot: 17, most: 13.6, gap: 1.6 },
  sideways: { head: 6.6, foot: 9.4, most: 8.2, gap: 1.6 },
  upright: { head: 12.5, foot: 22, most: 19.6, gap: 1.6 },
}
/** What is between two columns, and how wide both are together. */
const ASIDE = { gap: 2.4, wide: 104 }
/** The largest a perk beside a Tarot can be. Three of them are as high as the Tarot at most. */
const SIGNS: Record<Shape, number> = { computer: 3.9, sideways: 2.35, upright: 3.1 }
/** On an upright screen the Tarots are below the name and the portrait, which are this high with what is around them. */
const FIRST_LINE = { long: 9.6, short: 7.8 }
/** Below this height an upright screen has no room for everything, so what is under the rows gets smaller. */
const SHORT = 100
const SHORT_SIZES = {
  four: { head: 9.5, foot: 15.5, most: 19.6, gap: 1.7 },
  five: { head: 8.5, foot: 13, most: 19.6, gap: 1.4 },
  eight: { head: 8.5, foot: 19.8, most: 19.6, gap: 1.2 },
}
/** Names longer than this get smaller. */
const LONGEST: Record<Shape, number> = { computer: 11, sideways: 12, upright: 6.5 }
const LONGEST_LOW: Record<Shape, number> = { computer: 11, sideways: 5.4, upright: 4.6 }

export function boardSizes({ shape, height }: Screen, count: number) {
  const isShort = shape === 'upright' && height < SHORT && count > 3
  const isMany = count > 4
  const isMost = count > 5
  /** Rows of one line, without perks. */
  const isLow = isMost && shape !== 'computer'
  const columns = isMost && shape === 'sideways' ? 2 : 1
  const lines = Math.ceil(count / columns)
  const { head, foot, most, gap } = (isShort ? [SHORT_SIZES.four, SHORT_SIZES.five, SHORT_SIZES.eight] : [SIZES[shape], FIVE[shape], EIGHT[shape]])[isMost ? 2 : isMany ? 1 : 0]
  const free = height - head - foot
  const tall = Math.min(most, free / lines - gap)
  const shared = { isShort, isMany, isMost, isLow, lines, tall, step: tall + gap, top: head + Math.max(0, free - lines * (tall + gap)) * 0.3, aside: columns > 1 ? (ASIDE.wide + ASIDE.gap) / 2 : 0 }
  if (isLow) return { ...shared, tarot: Math.min(3.4, (tall - 1.4) / 1.65), sign: 0 }
  const tarot = shape === 'upright' ? Math.min(5.8, (tall - FIRST_LINE[isShort ? 'short' : 'long']) / 1.65) : (tall - (shape === 'computer' ? 1.8 : isMany ? 0.7 : 1.2)) / 1.65
  return { ...shared, tarot, sign: Math.min((tarot * 1.65) / 3 - 0.15, SIGNS[shape]) }
}

interface Props {
  view: TournamentView
  others: (rest: Rest) => ReactNode
  screen: Screen
  /** What this player saw on it last. It is kept up to date here. */
  last: RefObject<LastSeen | null>
  isCovered: boolean
  /** The head to head is already sliding in over it. */
  isLeft: boolean
  /** On to the head to head, or back to the room. */
  onGoOn: () => void
  /** Into a round that is still going on. */
  onWatch: (round: number) => void
  /** For whoever has no seat this is the way out. */
  onMenu: () => void
}

/**
 * The board of a tournament: everybody in order, with rounds won and lost, cards left, and Tarots with the perks on them.
 * Below them is who meets whom.
 * It comes before every head to head, and while others are still playing it shows how they are doing.
 */
export function Board({ view, others, screen, last, isCovered, isLeft, onGoOn, onWatch, onMenu }: Props) {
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
    last.current = board.rows.map(({ wins, losses, cards }) => ({ wins, losses, cards }))
  }, [board, last])

  /** Whose Tarots are shown large. */
  const [opened, setOpened] = useState<number | null>(null)
  // For whoever has no seat it goes on by itself.
  const isArmed = !busy && board.stage !== 'waiting' && you !== WATCHER
  const goOn = useEffectEvent(() => {
    if (!isArmed || isCovered || opened !== null) return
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
      <Picture board={board} you={you} people={people} screen={screen} isArmed={isArmed && !isLeft} onGoOn={() => goOn()} onWatch={onWatch} onTarots={setOpened} onMenu={onMenu} />
      {opened !== null && (
        <PerkScreen
          title={opened === you ? 'Your Tarots' : nameOf(people[opened])}
          player={{ tarots: board.rows[opened].tarots.map(tarotInfo), spare: [] }}
          screen={screen}
          onClose={() => setOpened(null)}
        />
      )}
      {!isLeft && others({ isBusy: busy, isCovered })}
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
  onWatch: (round: number) => void
  /** Somebody's Tarots are to be shown large. */
  onTarots: (seat: number) => void
  onMenu: () => void
}
/** The board itself, at one moment. `people` are those at the table, by seat. */
export function Picture({ board, you, people: atTable, screen, isArmed, onGoOn, onWatch, onTarots, onMenu }: PictureProps) {
  const { shape } = screen
  // He has no row, but somebody may have to face him.
  const people = [...atTable.slice(0, board.rows.length), THE_REAPER]
  const { isShort, isMany, isMost, isLow, lines, tall, step, top, aside, tarot, sign } = boardSizes(screen, board.rows.length)
  const name = (seat: number) => (seat === you ? 'You' : nameOf(people[seat]))
  const { champion } = board
  const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  return (
    // Anywhere on it goes on, as at the end of a round.
    <div className={['board', shape, isShort && 'short', isMany && 'many', isMost && 'most', isLow && 'low', isArmed && 'armed'].filter(Boolean).join(' ')} role="dialog" aria-label="Tournament" onClick={onGoOn}>
      <h2>{board.stage !== 'over' ? `Round ${board.round}` : champion === null ? 'A draw' : <><Dyed of={people[champion]}>{name(champion)}</Dyed> won</>}</h2>
      <ol className="board-rows">
        {/* By seat, so that a row can move to another place. */}
        {board.rows.map(({ wins, losses, cards, tarots, doing, isOut }, seat) => {
          const place = board.order.indexOf(seat)
          const person: Guest | undefined = people[seat] && { away: null, ...people[seat] }
          if (!person) return null
          const fits = Math.min(1, (isLow ? LONGEST_LOW : LONGEST)[shape] / name(seat).length)
          return (
            <li
              key={seat}
              data-row={seat}
              className={['board-row', seat === you && 'mine', isOut && 'out', doing === 'fighting' && 'plays', seat === champion && 'won'].filter(Boolean).join(' ')}
              style={{ '--own': COLORS[person.color], '--tall': tall.toFixed(2), '--tarot': tarot.toFixed(2), '--sign': sign.toFixed(2), '--fits': fits.toFixed(2), top: `calc(${(top + (place % lines) * step).toFixed(2)} * var(--u))`, left: place < lines ? 0 : `calc(${aside} * var(--u))`, transition: level() ? undefined : 'none' } as CSSProperties}
              aria-label={`${place + 1}. ${name(seat)}: ${wins} rounds won, ${losses} lost, ${cards} cards left${isOut ? ', out' : ''}${doing ? `, ${doing}` : ''}`}
            >
              <b className="board-place">{place + 1}</b>
              <span className="board-face">
                <Portrait person={person} />
                {doing && <Doing what={doing} />}
              </span>
              <b className="board-name">
                {seat === champion && <PixelPicture name="crown" />}
                <span><Dyed of={person}>{name(seat)}</Dyed></span>
                {/* Whoever is out may leave without anybody noticing. */}
                {person.away && !isOut && <PixelPicture name={person.away === 'lost' ? 'plug' : 'chip'} label={person.away === 'lost' ? 'No connection' : 'The computer plays for them'} />}
              </b>
              <span className="board-score">
                <Score wins={wins} losses={losses} />
                <small>Wins - Losses</small>
              </span>
              <span className="board-cards">
                <i>
                  <Card item={{ kind: 'back', id: 'back', of: 'playing', owner: person.color }} game="warot" decorative />
                </i>
                <b data-number="cards">{cards}</b>
                <small>Cards</small>
              </span>
              {isOut ? <b className="board-out">Out</b> : <OwnedBy of={seat === you ? null : (people[seat].worn ?? {})}><Tarots text={JSON.stringify(tarots)} name={name(seat)} hasPerks={!isLow} onOpen={() => onTarots(seat)} /></OwnedBy>}
            </li>
          )
        })}
      </ol>
      {(board.stage === 'over' || board.rows[you]?.isOut) && <div className="earned-corner brief"><Earned /></div>}
      <div className="board-foot">
        {board.pairs.length > 0 && (
          <div className={`meets ${board.pairs.length > 1 ? 'two' : ''}`} style={{ '--fits': isMany ? 1 : fitting(board.pairs, name, shape) } as CSSProperties}>
            {board.pairs.map((pair) => (
              <Meets key={pair.seats.join()} pair={pair} isMine={pair.seats[0] === you} onWatch={onWatch} people={people} name={name} />
            ))}
          </div>
        )}
        <div className="board-goes">{isArmed && <button className="duel-go">{isTouch ? 'Tap' : 'Click'} to continue</button>}</div>
      </div>
      <button
        className={`tb quiet ${you === WATCHER ? 'way-out' : 'board-menu'}`}
        onClick={(event) => {
          event.stopPropagation()
          onMenu()
        }}
      >
        {you === WATCHER ? (
          <>
            <PixelPicture name="eye" />
            Leave
          </>
        ) : (
          'Menu'
        )}
      </button>
    </div>
  )
}

/** Rounds won, a line, and rounds lost. */
export const Score = ({ wins, losses }: { wins: number; losses: number }) => (
  <span className="win-loss">
    <b data-number="wins">{wins}</b>
    <i />
    <b data-number="losses">{losses}</b>
  </span>
)

/** Three places for Tarots, each with its perks beside it. The numbers in the row change often, and these do not. */
const Tarots = memo(
  ({ text, name, hasPerks, onOpen }: { text: string; name: string; hasPerks: boolean; onOpen: () => void }) => {
    const own = (JSON.parse(text) as OwnedTarot[]).map(tarotInfo)
    const label = `${name}: ${own.map((tarot) => [tarotName(tarot.id), ...tarot.slots.flatMap(({ perk }) => (perk ? [perkTitle(perk)] : []))].join(', ')).join('. ') || 'No Tarots'}`
    return (
      <button
        className="board-tarots"
        aria-label={label}
        aria-disabled={own.length === 0}
        onClick={(event) => {
          if (own.length === 0) return
          event.stopPropagation()
          sound.pick(3)
          onOpen()
        }}
      >
        {Array.from({ length: PLACES }, (_, i) => (
          <span key={i} className="board-tarot">
            {own[i] ? (
              <>
                <i>
                  <TarotCard tarot={{ ...own[i], slots: [] }} />
                </i>
                {hasPerks && (
                  <span className="board-perks">
                    {own[i].slots.map((slot, k) => (
                      <i key={k} className={slot.perk ? '' : 'none'}>
                        <SlotPicture slot={slot} />
                      </i>
                    ))}
                  </span>
                )}
              </>
            ) : (
              <i className="none" />
            )}
          </span>
        ))}
      </button>
    )
  },
  (before, after) => before.text === after.text && before.name === after.name && before.hasPerks === after.hasPerks,
)

/** Long names are smaller. Two pairs next to each other have to stay clear of the Menu button, and one of them has a line of its own on an upright phone. */
function fitting(pairs: BoardPair[], name: (seat: number) => string, shape: Shape) {
  const letters = pairs.map(({ seats }) => seats.map(name).join('').length)
  const isButton = pairs.some(({ watch }) => watch !== null)
  if (shape === 'upright') return Math.min(1, (isButton ? 14 : 17) / Math.max(...letters)).toFixed(2)
  return Math.min(1, (shape === 'sideways' ? 27 : isButton ? 34 : 44) / letters.reduce((sum, one) => sum + one, 0)).toFixed(2)
}

type Everyone = ReturnType<typeof useEveryone>
function Someone({ seat, people, name }: { seat: number; people: Everyone; name: (seat: number) => string }) {
  const person = people[seat]
  return (
    person && (
      <span className={`someone ${isReaper(person) ? 'reaper' : ''}`} style={{ '--own': COLORS[person.color] } as CSSProperties}>
        <Portrait person={person} />
        <b><Dyed of={person}>{name(seat)}</Dyed></b>
      </span>
    )
  )
}
/** Two who meet each other. If their round can be watched, it is a button. */
function Meets({ pair: { seats: [one, two], isPlaying, watch }, isMine, onWatch, ...shared }: { pair: BoardPair; isMine: boolean; onWatch: (round: number) => void; people: Everyone; name: (seat: number) => string }) {
  const both = (
    <>
      <Someone seat={one} {...shared} />
      <i>vs</i>
      <Someone seat={two} {...shared} />
    </>
  )
  const looks = `meet ${isMine ? 'mine' : ''} ${isPlaying ? 'plays' : ''}`
  if (watch === null) return <span className={looks}>{both}</span>
  return (
    <button
      className={looks}
      onClick={(event) => {
        event.stopPropagation()
        sound.pick(3)
        onWatch(watch)
      }}
    >
      {both}
      <u>
        <PixelPicture name="eye" />
        <em>Watch</em>
      </u>
    </button>
  )
}
