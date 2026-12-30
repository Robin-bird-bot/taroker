import { useState } from 'react'
import type { Game } from '../../data'
import { SettingsOverTable } from '../door/Settings'
import { Lettering } from '../Lettering'
import { Panel } from './Panel'
import type { Screen } from './screen'

interface Props {
  game: Game
  screen: Screen
  onClose: () => void
  /** Not in a room: there the next game begins when everyone is back in it. */
  onNewGame?: () => void
  onLeave: () => void
  /** New game first asks what it should be like. */
  isAsking?: boolean
  /** Opens the Test panel, where there is one. */
  onTest?: () => void
}

/** The menu during a game. */
export function MenuPanel({ game, screen, onClose, onNewGame, onLeave, isAsking, onTest }: Props) {
  const [isSetting, setSetting] = useState(false)
  if (isSetting) return <SettingsOverTable game={game} screen={screen} onClose={() => setSetting(false)} />
  return (
    <Panel label="Menu" screen={screen} onClose={onClose} className="menu-panel">
      <Lettering as="h2" parts={['ui/menu']} label="Menu" />
      <button className="tb go named gems" onClick={onClose}>
        Keep playing
      </button>
      <button className="tb named" onClick={() => setSetting(true)}>
        Settings
      </button>
      {onNewGame && (
        <button className="tb named" onClick={onNewGame}>
          New game
        </button>
      )}
      <button className="tb named" onClick={onLeave}>
        {onNewGame ? 'Main menu' : 'Leave the game'}
      </button>
      {onTest && (
        <button className="tb named" onClick={onTest}>
          Test
        </button>
      )}
      {onNewGame ? (
        <p className="dim">{isAsking ? 'New game shows the settings first. This one goes on until you press Ready there.' : 'New game ends this one.'} Your game is saved after every move, so you can leave at any time and continue later.</p>
      ) : (
        <p className="dim">The others go on while this is open. If you lose the connection, the computer plays for you after 30 seconds, until you are back.</p>
      )}
    </Panel>
  )
}
