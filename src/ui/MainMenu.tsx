import { useEffect, type CSSProperties } from 'react'
import { GAME_INFO, GAMES, TAROTS, type Game } from '../data'
import { Card } from './cards/Card'
import { Lettering } from './Lettering'
import { go } from './router'
import { forgetDropped, useDroppedSaves } from './saves'
import * as taroker from './taroker/store'
import * as warot from './warot/store'

const FANS: Record<Game, string[]> = {
  taroker: ['high-priestess', 'magician', 'fool'],
  warot: ['death', 'justice', 'world'],
}

/** The stepped line where the two halves meet, running from top right to bottom left. */
const STEPS = 12
const steps = Array.from({ length: STEPS }, (_, i) => ({
  in: `calc(var(--stair) * ${STEPS - 1 - i})`,
  from: `${(i / STEPS) * 100}%`,
  to: `${((i + 1) / STEPS) * 100}%`,
}))
const down = steps.map((step) => `${step.in} ${step.from}, ${step.in} ${step.to}`).join(', ')
/** The same line lying down, for when the halves are above each other. */
const across = steps.map((step) => `${step.from} ${step.in}, ${step.to} ${step.in}`).join(', ')
const seam = {
  '--stairs': `polygon(${down}, 100% 100%, 100% 0)`,
  '--stairs-across': `polygon(${across}, 100% 100%, 0 100%)`,
} as CSSProperties

function Fan({ game }: { game: Game }) {
  return (
    <div className="fan" aria-hidden="true">
      {FANS[game].map((id) => {
        const tarot = TAROTS[game].find((card) => card.id === id)!
        return <Card key={id} item={{ kind: 'tarot', id, tarot }} game={game} showText={false} decorative />
      })}
    </div>
  )
}

export function MainMenu() {
  const canContinue = { taroker: taroker.useCanContinue(), warot: warot.useCanContinue() }
  const dropped = useDroppedSaves()
  // The message has been read once this screen is left.
  useEffect(() => () => forgetDropped(), [])
  const play = (game: Game, isNew: boolean) => {
    // Taroker has settings to choose first, and its game goes on until the new one begins. Warot deals at once.
    if (game === 'taroker') return go({ screen: 'play', game, ...((isNew || !canContinue.taroker) && { setup: 'all' }) })
    if (isNew) warot.leaveGame()
    go({ screen: 'play', game })
  }
  return (
    <main className="menu">
      <h1 className="sr-only">Taroker and Warot</h1>
      <div className="halves" style={seam}>
        {GAMES.map((game) => (
          <section key={game} className={`half ${game}`}>
            <Lettering as="h2" className="half-name" parts={[`${game}/_game`]} label={GAME_INFO[game].name} />
            <p className="half-subtitle">{GAME_INFO[game].subtitle}</p>
            <p className="half-line">{GAME_INFO[game].line}</p>
            <Fan game={game} />
            <div className="half-play">
              <button className="btn btn-main" onClick={() => play(game, false)}>
                {canContinue[game] ? 'Continue' : 'Play'}
                <span className="sr-only"> {GAME_INFO[game].name}</span>
              </button>
              {canContinue[game] && (
                <button className="btn" onClick={() => play(game, true)}>
                  New game<span className="sr-only"> of {GAME_INFO[game].name}</span>
                </button>
              )}
            </div>
          </section>
        ))}
      </div>
      {dropped.length > 0 && (
        <p className="menu-note" role="status">
          Your saved game of {dropped.map((game) => GAME_INFO[game].name).join(' and ')} was from an older version and could not be kept.
        </p>
      )}
      <nav className="menu-bar">
        <button className="btn" onClick={() => go({ screen: 'cards', game: 'taroker', set: 'tarots' })}>
          Cards
        </button>
        <button className="btn" onClick={() => go({ screen: 'settings' })}>
          Settings
        </button>
      </nav>
    </main>
  )
}
