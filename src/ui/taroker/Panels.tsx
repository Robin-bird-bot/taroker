import { HANDS } from '../../games/taroker/hands'
import { Card } from '../cards/Card'
import { LogPanel, Panel } from '../table/Panel'
import type { Screen } from '../table/screen'
import { MenuPanel } from '../table/MenuPanel'
import type { PanelName, TableData } from './tableData'
import { plural } from './words'

interface Props {
  panel: PanelName
  data: TableData
  screen: Screen
  onClose: () => void
  onNewGame: () => void
  onLeave: () => void
}

/** Whatever is open over the table, apart from a played hand. */
export function TablePanel({ panel, data, screen, onClose, onNewGame, onLeave }: Props) {
  const shared = { screen, onClose }
  switch (panel) {
    case 'menu':
      return <MenuPanel {...shared} onNewGame={onNewGame} onLeave={onLeave} />
    case 'log':
      return <LogPanel {...shared} lines={data.log} />
    case 'hands':
      return <HandList {...shared} />
    case 'draw':
      return (
        <Panel {...shared} label="Cards left to draw">
          {plural(data.drawCount, 'card')} left to draw
        </Panel>
      )
    case 'discards':
      return (
        <Panel {...shared} label="Your discard pile">
          {data.discards.length === 0 ? (
            'Nothing discarded yet'
          ) : (
            <div className="pile-panel">
              {data.discards.map(({ item }) => (
                <Card key={item.id} item={item} game="taroker" />
              ))}
            </div>
          )}
        </Panel>
      )
  }
}

/** Every poker hand, strongest first, straight from the rules. */
function HandList({ screen, onClose }: { screen: Screen; onClose: () => void }) {
  return (
    <Panel label="Poker hands" screen={screen} onClose={onClose} className="hand-list">
      <table>
        <tbody>
          {HANDS.map(({ id, name, needs, bonus }) => (
            <tr key={id}>
              <th scope="row">{name}</th>
              <td>{needs}</td>
              <td>{bonus > 0 && `+${bonus}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  )
}
