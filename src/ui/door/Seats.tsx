import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import type { Game } from '../../data'
import type { Chosen } from '../../engine/brains'
import { nameOf } from '../../engine/people'
import type { RoomSeat } from '../../online/messages'
import { Dyed } from '../feel/dyes/Dyed'
import { level, move } from '../feel/run'
import { sound } from '../feel/sound'
import { wordsFor } from '../table/bots'
import { COLORS } from '../table/people'
import { Fitting } from '../table/Fitting'
import { PixelPicture } from '../table/PixelPicture'
import { Sitter } from '../table/Portrait'
import type { Screen, Shape } from '../table/screen'

/* The people at a table before a game: with friends, or alone against computer players. */

export const GAME_COLORS: Record<Game, string> = { taroker: '#6f8fe8', warot: '#d9554a' }

/** How high everyone at the table is, in u. */
const TALL: Record<Shape, number> = { computer: 23.3, sideways: 15.6, upright: 18.2 }
/** A browser's bars leave an upright phone less high than it is. Then everything moves closer together, so that Start stays in sight. */
export const isShort = ({ shape, height }: Screen) => shape === 'upright' && height < 116
/** From five on they sit in rows of four, or close together in one row on a phone held sideways. An upright phone has less room with friends, because of the ways in. */
export const inFours = ({ shape }: Screen, seats: number, hasAdd: boolean) => seats > 4 || (shape === 'upright' && hasAdd && seats === 4)
export function tallIn(screen: Screen, count: number, isInFours: boolean) {
  if (isInFours) return { computer: 12.4, sideways: Math.min(13, 92 / count), upright: 9 }[screen.shape]
  if (isShort(screen)) return Math.max(10, Math.min(TALL.upright, (0.94 * screen.height - 60.8) / 2))
  return screen.shape === 'computer' && count > 4 ? 18.6 : TALL[screen.shape]
}

interface Props {
  seat: RoomSeat
  place: number
  u: number
  /** How high they are, in u. */
  tall: number
  isHost?: boolean
  /** They have just come, and rise from below the table. */
  isNew: boolean
  onYou?: () => void
  /** Their profile, when they have one. */
  onProfile?: () => void
  onRemove?: () => void
  /** What is chosen for a computer player. `onOpen` is for whoever may change it. */
  kind?: { game: Game; chosen: Chosen; onOpen?: () => void }
  /** What is known of the deck they bring. `onOpen` is for its owner. */
  deck?: { says: string; isBad?: boolean; onOpen?: () => void }
}
/** Somebody at the long table of a room, with their piece of its edge and their name. */
export function Seat({ seat, place, u, tall, isHost, isNew, onYou, onProfile, onRemove, kind: plate, deck }: Props) {
  const { person, kind, away, username } = seat
  const box = useRef<HTMLLIElement>(null)
  useLayoutEffect(() => {
    if (!isNew) return
    sound.pick(6)
    if (level()) move(box.current!, [{ translate: '0 30%', opacity: 0 }, { translate: '0 0', opacity: 1 }], 220, { easing: 'steps(6)' })
    // Only for whoever has just come.
  }, [])
  const name = nameOf(person)
  const sitter = <Sitter person={person} tall={tall} u={u} place={place} />
  return (
    <li ref={box} className={`room-seat ${kind} ${away ? 'away' : ''}`} style={{ '--c': COLORS[person.color] } as CSSProperties}>
      {onYou ? (
        <button className="room-you" onClick={onYou} aria-label="Change your name and character">
          {sitter}
        </button>
      ) : onProfile ? (
        <button className="room-you" onClick={onProfile} aria-label={`Profile of ${name}`}>
          {sitter}
        </button>
      ) : (
        <span className="room-you">{sitter}</span>
      )}
      <b>
        {isHost && <PixelPicture name="crown" label="Host" />}
        {kind === 'computer' && <PixelPicture name="chip" label="Computer player" />}
        {away && <PixelPicture name="plug" label="No connection" />}
        <Fitting><Dyed of={person}>{name}</Dyed></Fitting>
      </b>
      {username && <i className="room-username">@{username}</i>}
      {onRemove && (
        <button className="room-remove" onClick={onRemove} aria-label={`Remove ${name}`}>
          –
        </button>
      )}
      {plate && <Plate {...plate} name={name} />}
      {deck && (
        <button className={`bot-plate ${deck.isBad ? 'bad' : ''}`} disabled={!deck.onOpen} onClick={deck.onOpen} aria-label={`The deck of ${name}: ${deck.says}`}>
          <b>{deck.onOpen ? 'Your deck' : 'Deck'}</b>
          <i>{deck.says}</i>
        </button>
      )}
    </li>
  )
}
/** How well a computer player thinks and how it likes to play. */
function Plate({ game, chosen, onOpen, name }: NonNullable<Props['kind']> & { name: string }) {
  const [level, archetype] = wordsFor(game, chosen)
  return (
    <button className="bot-plate" disabled={!onOpen} onClick={onOpen} aria-label={`${name}: ${level}, ${archetype}`}>
      <b>{level}</b>
      <i>{archetype}</i>
    </button>
  )
}

/** One more computer player. */
export const AddSeat = ({ onAdd }: { onAdd: () => void }) => (
  <li className="room-seat add">
    <button onClick={onAdd} aria-label="Add a computer player">
      +
    </button>
  </li>
)
