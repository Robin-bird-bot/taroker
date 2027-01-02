import { useRef, type CSSProperties, type ReactNode } from 'react'
import { CHARACTERS, isReaper, type Person } from '../../engine/people'
import { asset } from '../assets'
import { dyeOf, lineOf } from '../feel/dyes/dyes'
import { Around, Coat, DyedEyes, EyesOnTop, useMotion } from '../feel/dyes/Dyed'
import { dyeClass } from '../feel/dyes/wardrobe'
import { DRAWN, movingParts, type Looks } from './looks'
import { painted, paintedParts, usePainted } from './painted'
import '../feel/portraits.css'
import './table.css'

/*
 * Everyone at the table is a Tarot character, and there are two pictures of each: a square one for menus and the like,
 * and one without a border for the table itself. Both are cut out of a sheet with a column for each character. The Reaper
 * is not on those, and has sheets of his own. Whoever wears colours of their own gets a picture that is painted for them.
 * A special colour of a name also shows here: in the frame, in the eyes, and in what moves over the parts that wear one.
 */

const across = (character: number) => `${(character / (CHARACTERS - 1)) * 100}%`
/** The row of a player's colour on both sheets: the colours of the card come first. Teal and pink are not on them, and stand in gray until they are painted. */
const rowOf = (color: number) => Math.min(color + 1, DRAWN - 1)

/** The square picture, in the player's colour or in colours of their own. What Burdens do to it goes over it. */
export function Portrait({ person, children }: { person: Looks; children?: ReactNode }) {
  const moves = useMotion()
  const dye = dyeOf(person)
  return (
    <div className={`portrait ${dye && moves ? `framed ${dyeClass(dye)}` : ''}`} style={{ '--own': lineOf(person) } as CSSProperties} aria-hidden="true">
      <Square person={person} />
      {children}
    </div>
  )
}
function Square({ person }: { person: Looks }) {
  usePainted(person, 'square')
  return (
    <i className="square-face" style={squareStyle(person)}>
      <Moving person={person} on="square" />
    </i>
  )
}
/** Two at most: every film is a picture that the browser has to put together again many times a second. */
const MOST_DYES = 2
/** What moves over a picture of them, or over one layer of it. */
function Moving({ person, on, layer = 'square' }: { person: Looks; on: 'folk' | 'square'; layer?: number | 'square' }) {
  const moves = useMotion()
  if (!moves || isReaper(person)) return null
  const { character } = person
  const dye = dyeOf(person)
  return (
    <>
      {movingParts(person).slice(0, MOST_DYES).map(({ dye: coat, slots }) => {
        const part = paintedParts(character, slots, on === 'folk' ? 'strip' : 'square')
        return part && <Coat key={coat} dye={coat} part={part} on={on} />
      })}
      {dye && <DyedEyes dye={dye} character={character} layer={layer} />}
    </>
  )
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
  /** Whether a special colour also shows around them. Not during a game: there it would be too much, and too slow. `uncrowned`: where a real crown lands on their head. */
  around?: boolean | 'uncrowned'
}

/** A character behind the edge of a table: a still body, the head, and up to two loose parts that move by whole pixels. */
export function Sitter({ person, tall, u, place = 0, children, around }: SitterProps) {
  const moves = useMotion()
  const dye = moves ? dyeOf(person) : undefined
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
    '--own': lineOf(person),
    '--wait': `${wait.current}s`,
  } as CSSProperties
  return (
    <div className="portrait sitter" data-character={person.character} style={style} aria-hidden="true">
      {around && dye && <Around dye={dye} character={person.character} place="behind" isUncrowned={around === 'uncrowned'} />}
      <div className="folk">
        {[0, 1, 2, 3].map((layer) => (
          <i key={layer}>
            <Moving person={person} on="folk" layer={layer} />
          </i>
        ))}
        {dye && <EyesOnTop dye={dye} character={person.character} />}
        {children && <div className="folk-burdens">{children}</div>}
      </div>
      {around && dye && <Around dye={dye} character={person.character} place="front" />}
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
