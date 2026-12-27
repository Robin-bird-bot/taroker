import type { CSSProperties } from 'react'
import { GAME_INFO, GAMES, TAROTS, type Game } from '../data'
import { Card } from './cards/Card'
import { Lettering } from './Lettering'
import { go } from './router'

const FANS: Record<Game, string[]> = {
  taroker: ['high-priestess', 'magician', 'fool'],
  warot: ['death', 'justice', 'world'],
}

/** The stepped line where the two halves meet, running from top right to bottom left. */
const STEPS = 12
const stairs = Array.from({ length: STEPS }, (_, i) => {
  const x = `calc(var(--stair) * ${STEPS - 1 - i})`
  return `${x} ${(i / STEPS) * 100}%, ${x} ${((i + 1) / STEPS) * 100}%`
}).join(', ')
const seam = { '--stairs': `polygon(${stairs}, 100% 100%, 100% 0)` } as CSSProperties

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
            <button className="btn btn-main half-play" onClick={() => go({ screen: 'play', game })}>
              Play<span className="sr-only"> {GAME_INFO[game].name}</span>
            </button>
          </section>
        ))}
      </div>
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
