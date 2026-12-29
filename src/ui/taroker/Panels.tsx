import { lazy, Suspense } from 'react'
import { HANDS } from '../../games/taroker/hands'
import { Card } from '../cards/Card'
import { LogPanel, Panel } from '../table/Panel'
import type { Screen } from '../table/screen'
import { MenuPanel } from '../table/MenuPanel'
import { RitualList } from './layouts/Rituals'
import { SkyCard } from './pieces'
import type { PanelName, TableData } from './tableData'
import { plural } from './words'

/** Only while the game runs on a computer it is being built on. The finished game does not contain it. */
const TestPanel = import.meta.env.DEV ? lazy(() => import('./dev/TestPanel')) : null

interface Props {
  panel: PanelName
  data: TableData
  screen: Screen
  onClose: () => void
  onOpen: (panel: PanelName) => void
  onNewGame: () => void
  onLeave: () => void
}

/** Whatever is open over the table, apart from a played hand. */
export function TablePanel({ panel, data, screen, onClose, onOpen, onNewGame, onLeave }: Props) {
  const shared = { screen, onClose }
  switch (panel) {
    case 'menu':
      return <MenuPanel {...shared} onNewGame={onNewGame} onLeave={onLeave} isAsking onTest={TestPanel ? () => onOpen('test') : undefined} />
    case 'test':
      return (
        TestPanel && (
          <Suspense>
            <TestPanel {...shared} />
          </Suspense>
        )
      )
    case 'sky':
      return (
        data.sky && (
          <Panel {...shared} label={data.sky.name} className="sky-panel">
            <SkyCard sky={data.sky} />
          </Panel>
        )
      )
    case 'log':
      return <LogPanel {...shared} lines={data.log} />
    case 'hands':
      return <HandList {...shared} />
    case 'rituals':
      return (
        <Panel {...shared} label="Rituals you hold" className="ritual-panel">
          {data.rituals.length === 0 ? 'No Rituals' : <RitualList rituals={data.rituals} />}
        </Panel>
      )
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
              {data.discards.map(({ id, item }) => (
                <Card key={id} item={item} game="taroker" />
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
