import { asset } from '../assets'
import { WINS_NEEDED } from '../../games/taroker/state'
import { Star } from '../table/Star'
import { lookedAt, type OnLook } from './looking'
import { listed, type SkyInfo } from './words'

/** A star for each round needed, which fills in once it is won. Pointing or tapping shows the Constellations of those rounds. */
export function Wins({ name, wins, won, onLook }: { name: string; wins: number; won: SkyInfo[]; onLook: OnLook }) {
  return (
    <button className="wins" aria-label={`${name}: ${wins} of ${WINS_NEEDED} rounds won${won.length > 0 ? `, under ${listed(won.map((sky) => sky.name))}` : ''}`} {...lookedAt({ won }, onLook)}>
      {Array.from({ length: Math.max(WINS_NEEDED, wins) }, (_, i) => (
        <Star key={i} on={i < wins} />
      ))}
    </button>
  )
}

/** A Constellation's picture: `` for the whole sky, `-figure` the outline, `-shadow`, or `-card`. */
export const skyArt = (id: string, part: '' | '-figure' | '-shadow' | '-card' = '') => asset(`art/constellations/pixel/${id}${part}.png`)

/** A picture of a theme or its Burden: `figure-`, `icon-`, `card-` or `face-` and its name. */
export const burdenArt = (name: string) => asset(`art/burdens/${name}.png`)

/** Alagard has no ö, so its two dots are drawn on. */
export function SkyName({ name }: { name: string }) {
  const [start, end] = name.split('ö')
  if (end === undefined) return name
  return (
    <span aria-label={name} role="text">
      {start}
      <i className="umlaut">o</i>
      {end}
    </span>
  )
}

/** The card of a Constellation, with what it does. */
export const SkyCard = ({ sky }: { sky: SkyInfo }) => (
  <div className="sky-card">
    <img src={skyArt(sky.id, '-card')} alt={sky.name} />
    <p>{sky.short}</p>
  </div>
)

const MOST_PIPS = 5

/**
 * Small symbols for how many turns of a kind are left: a card for each hand, a cross for each discard turn.
 * Cards can change those numbers. Past five there is one symbol and a number.
 */
export function Pips({ left, of, shape, label }: { left: number; of: number; shape: 'cards' | 'crosses'; label: string }) {
  const count = Math.max(left, of)
  const isMany = count > MOST_PIPS
  return (
    <span className={`pips ${shape}`} role="img" aria-label={`${left} ${label} left`}>
      {Array.from({ length: isMany ? 1 : count }, (_, i) => (
        <i key={i} className={i < left ? 'on' : ''} />
      ))}
      {isMany && <b>{left}</b>}
    </span>
  )
}
