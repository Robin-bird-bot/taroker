import type { UseInfo } from '../tableData'
import { art } from './art'

type Color = UseInfo['cost'][number]
const PICTURES: Record<Color, string> = { red: 'mana-r', blue: 'mana-b', white: 'mana-w' }

export const Orb = ({ color }: { color: Color }) => <img className="px orb" src={art(PICTURES[color])} alt={`${color} mana`} draggable={false} />

/** The most mana a player can have. */
const MOST = 4

/** A player's mana: four orbs, dark where there is none. */
export function ManaBar({ mana, name }: { mana: Color[]; name: string }) {
  return (
    <span role="img" aria-label={`${name}: ${mana.length > 0 ? mana.join(', ') : 'no'} mana`} className="mana-orbs">
      {Array.from({ length: MOST }, (_, i) => (
        <img key={i} className="px" src={art(mana[i] ? PICTURES[mana[i]] : 'mana-none')} alt="" draggable={false} />
      ))}
    </span>
  )
}

/** The button that uses a Tarot, with its cost. */
export function UseButton({ use, onUse, className = '' }: { use: UseInfo; onUse: () => void; className?: string }) {
  return (
    <button className={`tb go named tarot-use ${className}`} disabled={use.reason !== null} aria-label={`Use ${use.name}`} onClick={onUse}>
      <span>
        Use
        {use.cost.map((color, i) => (
          <Orb key={i} color={color} />
        ))}
      </span>
    </button>
  )
}
