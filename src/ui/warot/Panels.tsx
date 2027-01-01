import { lazy, Suspense, useMemo } from 'react'
import { useBadMoves } from '../badMoves'
import { Card } from '../cards/Card'
import { BadMovePanel } from '../table/BadMove'
import { MenuPanel } from '../table/MenuPanel'
import { Panel } from '../table/Panel'
import type { Screen } from '../table/screen'
import type { PanelName, TableData, WarotScene } from './tableData'
import { movesTold, warLog } from './logData'
import { WarLog } from './WarLog'

// Only while the game runs on the computer it is being built on. It is left out of the finished site.
const TestPanel = import.meta.env.DEV ? lazy(() => import('./dev/TestPanel')) : null

interface Props {
  panel: PanelName
  view: WarotScene
  data: TableData
  screen: Screen
  onClose: () => void
  onOpen: (panel: PanelName) => void
  onNewGame?: () => void
  /** The Test panel is only for a game for two. */
  canTest: boolean
  onLeave: () => void
}

/** Whatever is open over the table. */
export function TablePanel({ panel, view, data, screen, onClose, onOpen, onNewGame, canTest, onLeave }: Props) {
  const shared = { screen, onClose }
  const badMoves = useBadMoves('warot')
  if (panel === 'menu') return <MenuPanel game="warot" {...shared} onNewGame={onNewGame} onLeave={onLeave} onTest={TestPanel && canTest ? () => onOpen('test') : undefined} />
  if (panel === 'badMove') return <BadMovePanel {...shared} moves={badMoves} tell={(moves) => movesTold(view, moves)} />
  if (panel === 'log') return <Log view={view} {...shared} />
  if (panel === 'test') return <Suspense>{TestPanel && <TestPanel {...shared} />}</Suspense>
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

function Log({ view, ...shared }: { view: WarotScene; screen: Screen; onClose: () => void }) {
  const groups = useMemo(() => warLog(view), [view])
  return <WarLog groups={groups} {...shared} />
}
