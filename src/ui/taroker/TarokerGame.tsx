import { useEffect, useState } from 'react'
import { everyPlayingCard } from '../../engine/cards'
import { chooseMove } from '../../games/taroker/bots'
import { taroker, type TarokerState } from '../../games/taroker/rules'
import { useDeckImages } from '../cards/looks'
import { go, goBack } from '../router'
import { useScreen } from '../table/screen'
import { OpenHand } from './layouts/OpenHand'
// The table layout. To swap it, change this one line to another component from ./layouts.
import { TarokerTable as Table } from './layouts/TarokerTable'
import { TablePanel } from './Panels'
import { Setup } from './Setup'
import { act, leaveGame, newGame, useTaroker, YOU } from './store'
import type { PanelName } from './tableData'
import { useTable } from './useTable'
import './taroker.css'

/** Long enough to read a bot's move before the next one. */
const BOT_PAUSE = 1400
/** Time to see the last hand of a round before the winner is named. Also stops a double click on Play from skipping ahead. */
const END_PAUSE = 1000

export function TarokerGame() {
  const state = useTaroker()

  // Fetch every card picture up front, so none pops in late on a slow connection.
  const images = useDeckImages()
  useEffect(() => {
    for (const card of everyPlayingCard()) new Image().src = images.front('taroker', card)
    // Only needed once per visit.
  }, [])

  return state ? <Playing state={state} /> : <Setup />
}

function Playing({ state }: { state: TarokerState }) {
  const [box, screen] = useScreen()
  /** What is over the table: a panel, or a played hand by its id. */
  const [open, setOpen] = useState<{ panel: PanelName } | { hand: string } | null>(null)
  const [endPauseOver, setEndPauseOver] = useState(false)
  const { phase } = state

  // Bots wait while something covers the table, so no move is missed.
  useEffect(() => {
    if (open) return
    const [seat] = taroker.waitingFor(state)
    if (seat === undefined || seat === YOU) return
    const timer = window.setTimeout(() => act(chooseMove(taroker.viewFor(state, seat))), BOT_PAUSE)
    return () => window.clearTimeout(timer)
  }, [state, open])

  useEffect(() => {
    if (phase === 'playing') return
    const timer = window.setTimeout(() => setEndPauseOver(true), END_PAUSE)
    return () => {
      window.clearTimeout(timer)
      setEndPauseOver(false)
    }
  }, [phase])

  const view = taroker.viewFor(state, YOU)
  const close = () => setOpen(null)
  // The phase is checked too: when the next round starts, the pause is only reset after one more draw.
  const { data, actions } = useTable(view, endPauseOver && phase !== 'playing', {
    next: () => (phase === 'gameOver' ? newGame(view.players.length - 1) : act({ type: 'nextRound' })),
    leave: () => {
      leaveGame()
      go({ screen: 'menu' }, { replace: true })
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
