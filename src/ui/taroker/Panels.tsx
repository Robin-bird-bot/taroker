import { lazy, Suspense } from 'react'
import { useBadMoves } from '../badMoves'
import { Card } from '../cards/Card'
import { BadMovePanel } from '../table/BadMove'
import { LogPanel, Panel } from '../table/Panel'
import type { Screen } from '../table/screen'
import { MenuPanel } from '../table/MenuPanel'
import { HandGuide } from './HandGuide'
import { RitualList } from './layouts/Rituals'
import { movesSaid } from './said'
import { SkyCard } from './pieces'
import type { PanelName, TableActions, TableData, TarokerScene } from './tableData'
import { plural } from './words'

/** Only while the game runs on a computer it is being built on. The finished game does not contain it. */
const TestPanel = import.meta.env.DEV ? lazy(() => import('./dev/TestPanel')) : null

interface Props {
  panel: PanelName
  data: TableData
  scene: TarokerScene
  screen: Screen
  onClose: () => void
  onTake: TableActions['take']
  onOpen: (panel: PanelName) => void
  onNewGame?: () => void
  onLeave: () => void
}

/** Whatever is open over the table, apart from a played hand. */
export function TablePanel({ panel, data, scene, screen, onClose, onTake, onOpen, onNewGame, onLeave }: Props) {
  const shared = { screen, onClose }
  const badMoves = useBadMoves('taroker')
  switch (panel) {
    case 'menu':
      return <MenuPanel game="taroker" {...shared} onNewGame={onNewGame} onLeave={onLeave} onTest={TestPanel && onNewGame ? () => onOpen('test') : undefined} />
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
    case 'badMove':
      return <BadMovePanel {...shared} moves={badMoves} tell={(moves) => movesSaid(scene, moves)} />
    case 'hands':
      return <HandGuide {...shared} scene={scene} canTake={!data.isBusy && scene.phase === 'playing' && !scene.pending} onTake={onTake} />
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
