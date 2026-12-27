import { useEffect, useMemo, useState } from 'react'
import { everyPlayingCard } from '../../engine/cards'
import { warot, type WarotView } from '../../games/warot/rules'
import type { WarotState } from '../../games/warot/state'
import { useDeckImages } from '../cards/looks'
import { go, goBack } from '../router'
import { useScreen } from '../table/screen'
import { useShow } from '../table/useShow'
// The table layout. To swap it, change this one line to another component from ./layouts.
import { WarotTable as Table } from './layouts/WarotTable'
import { TablePanel } from './Panels'
import { act, botMove, leaveGame, newGame, RIVAL, useWarot, YOU } from './store'
import type { PanelName } from './tableData'
import { useTable } from './useTable'
import './warot.css'

/** Time to follow what the bot does. */
const BOT_PAUSE = 1200
/** The bot puts its opening card down shortly after each of yours. */
const PLACE_PAUSE = 500
/** Long enough to read two cards before they turn back over. */
const READ_PAUSE = 2200

export function WarotGame() {
  const game = useWarot()
  useEffect(() => {
    if (!game) newGame()
  }, [game])

  // Fetch every card picture up front, so none pops in late on a slow connection.
  const images = useDeckImages()
  useEffect(() => {
    for (const card of everyPlayingCard()) new Image().src = images.front('warot', card)
    // Only needed once per visit.
  }, [])

  return game && <Playing state={game.state} order={game.order} />
}

const placed = (view: WarotView, seat: number) => view.players[seat].lanes.filter(Boolean).length
/** While opening cards go down the bot keeps one behind you, until you are done. */
const isBotsMove = (state: WarotState, view: WarotView) =>
  warot.waitingFor(state).includes(RIVAL) &&
  (state.phase !== 'placing' || placed(view, YOU) > placed(view, RIVAL) || placed(view, YOU) === view.opening[YOU])

function Playing({ state, order }: { state: WarotState; order: string[] }) {
  const [box, screen] = useScreen()
  const [open, setOpen] = useState<PanelName | null>(null)
  const latest = useMemo(() => warot.viewFor(state, YOU), [state])
  const { view, busy } = useShow(latest, async () => {})

  // The bot waits while something covers the table, so no move is missed.
  useEffect(() => {
    if (open || busy || !isBotsMove(state, latest)) return
    const timer = window.setTimeout(botMove, state.phase === 'placing' ? PLACE_PAUSE : BOT_PAUSE)
    return () => window.clearTimeout(timer)
  }, [state, latest, open, busy])

  // After a fight both cards stay up for a moment, then turn back over.
  const isReading = latest.pending?.type === 'look' && latest.pending.why === 'fight' && latest.pending.seats.includes(YOU)
  useEffect(() => {
    if (open || busy || !isReading) return
    const timer = window.setTimeout(() => act({ type: 'seen', seat: YOU }), READ_PAUSE)
    return () => window.clearTimeout(timer)
  }, [isReading, open, busy])

  const { data, actions } = useTable(view, busy, order, {
    openPanel: setOpen,
    next: () => act({ type: 'nextRound' }),
    again: () => newGame(),
    leave: () => {
      leaveGame()
      go({ screen: 'menu' }, { replace: true })
    },
  })
  const close = () => setOpen(null)

  return (
    <main className="warot-table">
      <h1 className="sr-only">Warot</h1>
      <div ref={box} className="table-room">
        {screen && <Table data={data} actions={actions} covered={open !== null} screen={screen} />}
      </div>
      {screen && open && (
        <TablePanel
          panel={open}
          data={data}
          screen={screen}
          onClose={close}
          onNewGame={() => {
            close()
            newGame()
          }}
          onLeave={() => goBack({ screen: 'menu' })}
        />
      )}
    </main>
  )
}
