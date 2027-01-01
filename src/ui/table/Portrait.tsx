import { useRef, type CSSProperties, type ReactNode } from 'react'
import { CHARACTERS, isReaper, type Person } from '../../engine/people'
import { asset } from '../assets'
import { DRAWN, type Looks } from './looks'
import { painted, usePainted } from './painted'
import { COLORS } from './people'
import '../feel/portraits.css'
import './table.css'

/*
 * Everyone at the table is a Tarot character, and there are two pictures of each: a square one for menus and the like,
 * and one without a border for the table itself. Both are cut out of a sheet with a column for each character. The Reaper
 * is not on those, and has sheets of his own. Whoever wears colours of their own gets a picture that is painted for them.
 */

const across = (character: number) => `${(character / (CHARACTERS - 1)) * 100}%`
/** The row of a player's colour on both sheets: the colours of the card come first. Teal and pink are not on them, and stand in gray until they are painted. */
const rowOf = (color: number) => Math.min(color + 1, DRAWN - 1)

/** The square picture, in the player's colour or in colours of their own. What Burdens do to it goes over it. */
export function Portrait({ person, children }: { person: Looks; children?: ReactNode }) {
  return (
    <div className="portrait" style={{ '--own': COLORS[person.color] } as CSSProperties} aria-hidden="true">
      <Square person={person} />
      {children}
    </div>
  )
}
function Square({ person }: { person: Looks }) {
  usePainted(person, 'square')
  return <i className="square-face" style={squareStyle(person)} />
}
export function squareStyle(person: Looks): CSSProperties {
  const own = isReaper(person) ? asset('art/portraits/square/22-reaper.png') : painted(person, 'square')
  return own
    ? { backgroundImage: `url("${own}")`, backgroundSize: '100% 100%' }
    : { backgroundImage: `url("${asset('art/portraits/square-sheet.png')}")`, backgroundPosition: `${across(person.character)} ${(rowOf(person.color) / (DRAWN - 1)) * 100}%` }
}

/** A cell of the table sheet, in its own pixels. */
const CELL = { wide: 102, tall: 88 }
/** Every player starts moving at another moment. */
const APART = 1.13

interface SitterProps {
  person: Looks & Pick<Person, 'inCardColors'>
  /** How high the picture is, and the size of one unit in pixels. */
  tall: number
  u: number
  /** Their place in the row. */
  place?: number
  /** What Burdens do to them. It only shows on the character. */
  children?: ReactNode
}

/** A character behind the edge of a table: a still body, the head, and up to two loose parts that move by whole pixels. */
export function Sitter({ person, tall, u, place = 0, children }: SitterProps) {
  const ratio = globalThis.devicePixelRatio || 1
  // The movement goes on from where it was when the size changes.
  const wait = useRef(-place * APART)
  const sheet = asset('art/portraits/table-sheet.png')
  /** A sheet with nobody else on it. */
  const own = usePainted(person, 'strip') ?? (isReaper(person) ? asset('art/portraits/table/22-reaper-sheet.png') : null)
  const style = {
    '--tall': `calc(${tall} * var(--u))`,
    '--wide': `calc(${((tall * CELL.wide) / CELL.tall).toFixed(3)} * var(--u))`,
    '--pixel': `${Math.max(1, Math.round((tall * u * ratio) / CELL.tall)) / ratio}px`,
    '--sheet': `url("${own ?? sheet}")`,
    '--across': own ? 0 : across(person.character),
    '--row': own || person.inCardColors ? 0 : rowOf(person.color) * 4,
    ...(own && { '--last': 3, '--sheet-size': '100% 400%' }),
    // Burdens are cut out with the shape of the character, which is the same in every colour.
    ...(children && { '--shape': `url("${sheet}") ${across(person.character)}` }),
    '--own': COLORS[person.color],
    '--wait': `${wait.current}s`,
  } as CSSProperties
  return (
    <div className="portrait sitter" data-character={person.character} style={style} aria-hidden="true">
      <div className="folk">
        <i />
        <i />
        <i />
        <i />
        {children && <div className="folk-burdens">{children}</div>}
      </div>
    </div>
  )
}

/** Someone at a table without a game, as in a room. Its size comes from the stylesheet around it. */
export const Seated = ({ people, tall, u }: { people: SitterProps['person'][]; tall: number; u: number }) => (
  <span className="seated">
    {people.map((person, i) => (
      <Sitter key={i} person={person} tall={tall} u={u} place={i} />
    ))}
  </span>
)
