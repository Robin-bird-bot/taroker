import { useEffect, type CSSProperties } from 'react'
import { GAME_INFO, GAMES, TAROTS, type Game } from '../data'
import { nameOf } from '../engine/people'
import { Card } from './cards/Card'
import { Night, useRollOpen } from './door/Night'
import { sound } from './feel/sound'
import { go, type Route } from './router'
import { forgetDropped, useDroppedSaves } from './saves'
import { COLORS, useMyPeople } from './table/people'
import { Portrait } from './table/Portrait'

const FANS: Record<Game, number[]> = { taroker: [18, 1, 19], warot: [7, 16, 13] }
const GAME_COLORS: Record<Game, string> = { taroker: '#6f8fe8', warot: '#d9554a' }

/** The first screen: both games, who you are, and a way into a friend's room. */
export function MainMenu() {
  // The message has been read once this screen is left.
  useEffect(() => () => forgetDropped(), [])
  return <Night title="Taroker and Warot">{() => <FrontDoor />}</Night>
}

function FrontDoor() {
  const box = useRollOpen<HTMLDivElement>()
  const [you] = useMyPeople()
  const dropped = useDroppedSaves()
  const to = (route: Route) => () => {
    sound.pick(3)
    go(route)
  }
  return (
    <div ref={box} className="door">
      <div className="door-games">
        {GAMES.map((game) => (
          <button key={game} className="door-game" style={{ '--c': GAME_COLORS[game] } as CSSProperties} onClick={to({ screen: 'how', game })}>
            <b>{GAME_INFO[game].name}</b>
            <span className="door-cards" aria-hidden="true">
              {FANS[game].map((number, i) => {
                const tarot = TAROTS[game][number]
                return (
                  <span key={tarot.id} style={{ rotate: `${(i - 1) * 7}deg`, translate: `0 ${Math.abs(i - 1) * 4}%` }}>
                    <Card item={{ kind: 'tarot', id: tarot.id, tarot }} game={game} showText={false} decorative />
                  </span>
                )
              })}
            </span>
          </button>
        ))}
      </div>
      <div className="door-pair">
        <button className="door-small" style={{ '--c': COLORS[you.color] } as CSSProperties} onClick={to({ screen: 'you' })}>
          <Portrait person={you} />
          <b>{nameOf(you)}</b>
        </button>
        <button className="door-small" style={{ '--c': '#3fc79a' } as CSSProperties} onClick={to({ screen: 'join' })}>
          <b>Join a Room</b>
        </button>
      </div>
      {dropped.length > 0 && (
        <p className="door-note" role="status">
          Your saved game of {dropped.map((game) => GAME_INFO[game].name).join(' and ')} was from an older version and could not be kept.
        </p>
      )}
      <nav className="door-more">
        <button onClick={to({ screen: 'cards', game: 'taroker', set: 'tarots' })}>Cards</button>
        <button onClick={to({ screen: 'settings' })}>Settings</button>
      </nav>
    </div>
  )
}
