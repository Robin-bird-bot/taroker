import { Card } from '../cards/Card'
import { MenuPanel } from '../table/MenuPanel'
import { LogPanel, Panel } from '../table/Panel'
import type { Screen } from '../table/screen'
import type { PanelName, TableData } from './tableData'

interface Props {
  panel: PanelName
  data: TableData
  screen: Screen
  onClose: () => void
  onNewGame: () => void
  onLeave: () => void
}

/** Whatever is open over the table. */
export function TablePanel({ panel, data, screen, onClose, onNewGame, onLeave }: Props) {
  const shared = { screen, onClose }
  if (panel === 'menu') return <MenuPanel {...shared} onNewGame={onNewGame} onLeave={onLeave} />
  if (panel === 'log') return <LogPanel {...shared} lines={data.log} />
  const { name, lost } = panel === 'yourLost' ? data.players.you : data.players.them
  return (
    <Panel {...shared} label={panel === 'yourLost' ? 'Cards you lost' : `Cards ${name} lost`}>
      {lost.length === 0 ? (
        'Nothing lost yet'
      ) : (
        <div className="pile-panel">
          {lost.map(({ item }, i) => (
            <Card key={i} item={item} game="warot" />
          ))}
        </div>
      )}
    </Panel>
  )
}
