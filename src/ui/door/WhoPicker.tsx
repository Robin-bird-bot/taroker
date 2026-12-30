import type { CSSProperties } from 'react'
import { TAROTS } from '../../data'
import { CHARACTERS, COLOR_NAMES } from '../../engine/people'
import { sound } from '../feel/sound'
import { changePerson, COLORS, useMyPeople } from '../table/people'
import { Portrait, Sitter } from '../table/Portrait'
import type { Screen } from '../table/screen'
import { Choices } from '../taroker/setup/controls'

/** How high the one you are choosing is, in u. */
const TALL = { computer: 22.43, sideways: 17.25, upright: 22.43 }

/** Which character someone is, their colour, and whether they sit at the table in it. `index` is 0 for you, and then the computer players. */
export function WhoPicker({ index, screen }: { index: number; screen: Screen }) {
  const person = useMyPeople()[index]
  const change = (what: Parameters<typeof changePerson>[1]) => {
    sound.pick(3)
    changePerson(index, what)
  }
  return (
    <div className="who-picker" style={{ '--c': COLORS[person.color] } as CSSProperties}>
      <div className="who-now">
        <span className="seat-edge">
          <Sitter key={person.character} person={person} tall={TALL[screen.shape]} u={screen.u} />
        </span>
        <b>{TAROTS.taroker[person.character].name}</b>
        <div className="who-colors" role="group" aria-label="Color">
          {COLORS.map((color, i) => (
            <button key={color} style={{ '--k': color } as CSSProperties} aria-label={COLOR_NAMES[i]} aria-pressed={i === person.color} onClick={() => change({ color: i })} />
          ))}
        </div>
        <Choices label="At the table" choices={[[false, 'Player Color'], [true, 'Card Colors']] as const} chosen={person.inCardColors} onPick={(inCardColors) => changePerson(index, { inCardColors })} />
      </div>
      <div className="who-all" role="group" aria-label="Character">
        {Array.from({ length: CHARACTERS }, (_, character) => (
          <button key={character} aria-label={TAROTS.taroker[character].name} aria-pressed={character === person.character} onClick={() => change({ character })}>
            <Portrait person={{ character, color: person.color }} />
          </button>
        ))}
      </div>
    </div>
  )
}
