import type { CSSProperties } from 'react'
import type { Person } from '../../../engine/people'
import type { Doing as What } from '../../../games/warot/state'
import { level } from '../../feel/run'
import { COLORS } from '../../table/people'
import { PixelPicture } from '../../table/PixelPicture'
import { Portrait } from '../../table/Portrait'
import './doing.css'

/** A thought bubble. Its three dots come up one after another. */
const Thought = () => (
  <svg viewBox="0 0 15 13" shapeRendering="crispEdges" aria-hidden="true">
    <path fill="#0a0508" d="M3 0h9v1h2v1h1v6h-1v1h-2v1H6v1H5v1H4v1H2v-1h1v-2H2V9H1V8H0V2h1V1h2z" />
    <path fill="#fff6e6" d="M3 1h9v1h2v6h-2v1H5v1H4V9H2V8H1V2h2z" />
    {[3, 6.5, 10].map((x) => (
      <path key={x} className="dot" fill="#0a0508" d={`M${x} 4h2v2h-2z`} />
    ))}
  </svg>
)
const WORDS: Record<What, string> = { fighting: 'Fighting', choosing: 'Choosing', ready: 'Ready' }

/** A small sign at the corner of a portrait: what somebody is doing. It never says what they choose. */
export const Doing = ({ what }: { what: What }) => (
  <span className={`doing ${what} ${level() ? '' : 'still'}`} role="img" aria-label={WORDS[what]}>
    {what === 'choosing' ? <Thought /> : <PixelPicture name={what === 'ready' ? 'check' : 'swords'} />}
  </span>
)

/** Somebody else, for as long as you are choosing yourself. */
export interface Other {
  person: Pick<Person, 'character' | 'color'>
  name: string
  what: What
}
/** The others, small, in the corner of the screen you choose on. */
export const Crowd = ({ others }: { others: Other[] }) => (
  <ul className={`crowd ${others.length > 4 ? 'big' : ''}`} aria-label="What the others are doing">
    {others.map(({ person, name, what }, i) => (
      <li key={i} title={name} style={{ '--own': COLORS[person.color] } as CSSProperties}>
        <span className="sr-only">{name}</span>
        <Portrait person={person} />
        <Doing what={what} />
      </li>
    ))}
  </ul>
)
