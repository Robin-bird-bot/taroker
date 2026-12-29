import { Lettering } from '../Lettering'
import { SettingsList } from '../SettingsList'
import { Panel } from './Panel'
import type { Screen } from './screen'

interface Props {
  screen: Screen
  onClose: () => void
  onNewGame: () => void
  onLeave: () => void
  /** New game first asks what it should be like. */
  isAsking?: boolean
  /** Opens the Test panel, where there is one. */
  onTest?: () => void
}

/** The menu during a game. */
export function MenuPanel({ screen, onClose, onNewGame, onLeave, isAsking, onTest }: Props) {
  return (
    <Panel label="Menu" screen={screen} onClose={onClose} className="menu-panel">
      <div>
        <Lettering as="h2" parts={['ui/menu']} label="Menu" />
        <button className="tb go named gems" onClick={onClose}>
          Keep playing
        </button>
        <button className="tb named" onClick={onNewGame}>
          New game
        </button>
        <button className="tb named" onClick={onLeave}>
          Main menu
        </button>
        {onTest && (
          <button className="tb named" onClick={onTest}>
            Test
          </button>
        )}
        <p className="dim">{isAsking ? 'New game shows the settings first. This one goes on until you press Ready there.' : 'New game ends this one.'} Your game is saved after every move, so you can leave at any time and continue later.</p>
      </div>
      <div>
        <SettingsList />
      </div>
    </Panel>
  )
}
