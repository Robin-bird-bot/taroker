import type { Game } from '../../data'
import type { Chosen } from '../../engine/brains'
import { nameOf, type Person } from '../../engine/people'
import { sound } from '../feel/sound'
import { BotKind } from '../setup/BotKind'
import { COLORS } from '../table/people'
import { Sitter } from '../table/Portrait'
import type { Screen } from '../table/screen'
import { PageBox } from './Night'

/** One computer player at a table: how well it thinks and how it likes to play. Whoever has chosen the others as well can copy it to all of them. */
interface Props {
  game: Game
  person: Person
  chosen: Chosen
  screen: Screen
  onChoose: (chosen: Chosen) => void
  /** Left out while there is only one. */
  onEvery?: () => void
  onBack: () => void
}
export function BotWindow({ game, person, chosen, screen, onChoose, onEvery, onBack }: Props) {
  const tall = { computer: 19, sideways: 14.6, upright: 20.7 }[screen.shape]
  return (
    <PageBox name={nameOf(person)} color={COLORS[person.color]} className="one-bot" onBack={onBack}>
      <div className="setup-page">
        <span className="one-bot-face">
          <Sitter person={person} tall={tall} u={screen.u} place={1} />
        </span>
        <div>
          <BotKind game={game} chosen={chosen} onChoose={onChoose} />
          {onEvery && (
            <button className="one-bot-every" onClick={() => (sound.coin(), onEvery())}>
              Use for every bot
            </button>
          )}
        </div>
      </div>
    </PageBox>
  )
}
