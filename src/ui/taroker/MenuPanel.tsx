import { HANDS } from '../../games/taroker/hands'
import { Lettering } from '../Lettering'
import { screenStyle, type Screen } from '../table/screen'
import { Veil } from './Veil'

interface Props {
  screen: Screen
  onClose: () => void
  onNewGame: () => void
  onLeave: () => void
}

/** The menu during a game, with every hand and its bonus to look up. */
export function MenuPanel({ screen, onClose, onNewGame, onLeave }: Props) {
  return (
    <Veil label="Menu" onClose={onClose} className={`menu-panel ${screen.shape}`} style={screenStyle(screen)}>
      <div className="box" data-inside>
        <div className="menu-buttons">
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
        </div>
        <table>
          <thead>
            <tr>
              <th>Hand</th>
              <th>Cards</th>
              <th>Bonus</th>
            </tr>
          </thead>
          <tbody>
            {HANDS.map((hand) => (
              <tr key={hand.id}>
                <th scope="row">{hand.name}</th>
                <td>{hand.cards}</td>
                <td>{hand.bonus ? `+${hand.bonus}` : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Veil>
  )
}
