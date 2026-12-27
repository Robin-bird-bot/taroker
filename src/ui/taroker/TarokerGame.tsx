import { useEffect, useMemo, useState } from 'react'
import { everyPlayingCard } from '../../engine/cards'
import { chooseMove, difficulty } from '../../games/taroker/bots'
import { taroker, type TarokerState, type TarokerView } from '../../games/taroker/rules'
import { useDeckImages } from '../cards/looks'
import { stopShows } from '../feel/run'
import { goBack } from '../router'
import { useScreen } from '../table/screen'
import { thinkingTime } from '../table/think'
import { useShow } from '../table/useShow'
import { OpenHand } from './layouts/OpenHand'
// The table layout. To swap it, change this one line to another component from ./layouts.
import { TarokerTable as Table } from './layouts/TarokerTable'
import { TablePanel } from './Panels'
import { Setup } from './Setup'
import { playTaroker } from './shows'
import { act, leaveGame, newGame, useTaroker, YOU } from './store'
import type { PanelName, TarokerScene } from './tableData'
import { useTable } from './useTable'
import './taroker.css'

export function TarokerGame() {
  const game = useTaroker()

  // Fetch every card picture up front, so none pops in late on a slow connection.
  const images = useDeckImages()
  useEffect(() => {
    for (const card of everyPlayingCard()) new Image().src = images.front('taroker', card)
    // Only needed once per visit.
  }, [])

  return game ? <Playing key={game.id} state={game.state} order={game.order} isNew={game.isNew} /> : <Setup />
}

/** The table before the first cards are dealt. */
const beforeDeal = (view: TarokerView): TarokerScene => ({ ...view, isUndealt: true, hand: [], cardsToDraw: view.cardsToDraw + view.hand.length })

function Playing({ state, order, isNew }: { state: TarokerState; order: string[]; isNew: boolean }) {
  const [box, screen] = useScreen()
  /** What is over the table: a panel, or a played hand by its id. */
  const [open, setOpen] = useState<{ panel: PanelName } | { hand: string } | null>(null)
  const latest: TarokerScene = useMemo(() => taroker.viewFor(state, YOU), [state])
  const { view, busy } = useShow(latest, playTaroker, isNew ? beforeDeal(latest) : undefined)

  // Bots wait until everything has been shown, and while something covers the table, so no move is missed.
  useEffect(() => {
    if (open || busy) return
    const [seat] = taroker.waitingFor(state)
    if (seat === undefined || seat === YOU) return
    const bots = taroker.viewFor(state, seat)
    const timer = window.setTimeout(() => act(chooseMove(bots)), thinkingTime(difficulty(bots)))
    return () => window.clearTimeout(timer)
  }, [state, open, busy])

  const close = () => setOpen(null)
  const { data, actions } = useTable(view, busy, order, {
    // Whatever is still being destroyed is cut short. The rules have already put it where it goes.
    next: () => {
      stopShows()
      if (state.phase === 'gameOver') newGame(state.players.length - 1)
      else act({ type: 'nextRound' })
    },
    openPanel: (panel) => setOpen({ panel }),
    openHand: (hand) => setOpen({ hand }),
  })
  const owner = open && 'hand' in open ? data.players.find(({ hands }) => hands.some(({ id }) => id === open.hand)) : undefined
  const hand = owner?.hands.find(({ id }) => open && 'hand' in open && id === open.hand)

  return (
    <main className="taroker-table">
      <h1 className="sr-only">Taroker</h1>
      <div ref={box} className="table-room">
        {screen && <Table data={data} actions={actions} covered={open !== null} screen={screen} />}
      </div>
      {screen && owner && hand && <OpenHand hand={hand} color={owner.color} screen={screen} onClose={close} />}
      {screen && open && 'panel' in open && (
        <TablePanel
          panel={open.panel}
          data={data}
          screen={screen}
          onClose={close}
          onNewGame={leaveGame}
          onLeave={() => goBack({ screen: 'menu' })}
        />
      )}
    </main>
  )
}
