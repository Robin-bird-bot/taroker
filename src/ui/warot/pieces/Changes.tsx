import type { ChangeInfo } from '../info'
import { Icon } from './Look'

const signed = (value: number) => (value > 0 ? `+${value}` : `\u2212${Math.abs(value)}`)

/** What something adds to a card's attack and defense, or takes away. */
export function Changes({ change: { attack, defense } }: { change: Pick<ChangeInfo, 'attack' | 'defense'> }) {
  return (
    <span className="changes">
      {(['attack', 'defense'] as const).map((kind) => {
        const value = kind === 'attack' ? attack : defense
        return (
          value !== 0 && (
            <b key={kind} className={value > 0 ? 'gain' : 'loss'}>
              <Icon name={kind === 'attack' ? 'i-atk' : 'i-def'} />
              <span className="sr-only">{kind}</span> {signed(value)}
            </b>
          )
        )
      })}
    </span>
  )
}
