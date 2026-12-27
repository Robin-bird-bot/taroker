import { Lettering } from '../Lettering'
import { Panel } from '../table/Panel'
import type { Screen } from '../table/screen'

interface Props {
  screen: Screen
  onClose: () => void
  onNewGame: () => void
  onLeave: () => void
}

/** The menu during a game. */
export function MenuPanel({ screen, onClose, onNewGame, onLeave }: Props) {
  return (
    <Panel label="Menu" screen={screen} onClose={onClose} className="menu-panel">
      <Lettering as="h2" parts={['ui/menu']} label="Menu" />
      <button className="tb go" onClick={onClose}>
        Keep playing
      </button>
      <button className="tb" onClick={onNewGame}>
        New game
      </button>
      <button className="tb" onClick={onLeave}>
        Main menu
      </button>
      <p className="dim">New game ends this one. If you go to the main menu, this one waits here until you close the page.</p>
    </Panel>
  )
}
