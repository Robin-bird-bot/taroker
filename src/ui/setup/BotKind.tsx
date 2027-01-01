import { BOT_KINDS, type Game } from '../../data'
import { RANDOM, type Chosen, type Kind } from '../../engine/brains'
import { sound } from '../feel/sound'
import { Choices } from './controls'
import type { Help } from './help'
import { QuestionMark } from './QuestionMark'

/* How well a computer player thinks, and how it likes to play: two rows, in Taroker's Players and in the window at a table. */

const WHAT = {
  levels: ['How well a computer player thinks. It never gets extra cards and never sees yours.', 'Nobody knows until the game ends.'],
  archetypes: ['How it likes to play.', 'You have to work it out. It is shown when the game ends.'],
} as const
/** All of them by name, and what each is like. They come from the data, so a new one is explained as well. */
const helpFor = (game: Game, which: keyof typeof WHAT): Help => ({
  what: WHAT[which][0],
  choices: [...BOT_KINDS[game][which].map(({ name, says }) => [name, says] as const), ['Random', WHAT[which][1]] as const],
})
const withRandom = (kinds: readonly Kind[]) => [...kinds.map(({ id, name }) => [id, name] as const), [RANDOM, 'Random'] as const]

const LEFT = 'M4 0h1v9h-1zM3 1h1v7h-1zM2 2h1v5h-1zM1 3h1v3h-1zM0 4h1v1h-1z'
const RIGHT = 'M0 0h1v9h-1zM1 1h1v7h-1zM2 2h1v5h-1zM3 3h1v3h-1zM4 4h1v1h-1z'
const Arrow = ({ d }: { d: string }) => (
  <svg viewBox="0 0 5 9" shapeRendering="crispEdges" aria-hidden="true">
    <path d={d} fill="currentColor" />
  </svg>
)

export function BotKind({ game, chosen, onChoose }: { game: Game; chosen: Chosen; onChoose: (chosen: Chosen) => void }) {
  const levels = withRandom(BOT_KINDS[game].levels)
  const archetypes = withRandom(BOT_KINDS[game].archetypes)
  const place = archetypes.findIndex(([id]) => id === chosen.archetype)
  // Round and round, because there can be many of them.
  const turn = (by: 1 | -1) => {
    onChoose({ ...chosen, archetype: archetypes[(place + by + archetypes.length) % archetypes.length][0] })
    sound.pick(by > 0 ? 4 : 2)
  }
  return (
    <div className="bot-kind">
      <div className="setup-line">
        <span>
          Difficulty
          <QuestionMark about="Difficulty" help={helpFor(game, 'levels')} />
        </span>
        <Choices label="Difficulty" choices={levels} chosen={chosen.level} onPick={(level) => onChoose({ ...chosen, level })} />
      </div>
      <div className="setup-line" role="group" aria-label="Archetype">
        <span>
          Archetype
          <QuestionMark about="Archetype" help={helpFor(game, 'archetypes')} />
        </span>
        <div className="bot-archetype">
          <button onClick={() => turn(-1)} aria-label="Archetype: the one before">
            <Arrow d={LEFT} />
          </button>
          <output aria-live="polite">{archetypes[place]?.[1]}</output>
          <button onClick={() => turn(1)} aria-label="Archetype: the next one">
            <Arrow d={RIGHT} />
          </button>
        </div>
      </div>
    </div>
  )
}
