import { useEffect, useMemo, useState } from 'react'
import { everyPlayingCard } from '../../engine/cards'
import { warot, type WarotView } from '../../games/warot/rules'
import type { WarotState } from '../../games/warot/state'
import { useDeckImages } from '../cards/looks'
import { lasting, stopShows } from '../feel/run'
import { goBack } from '../router'
import { useScreen } from '../table/screen'
import { thinkingTime } from '../table/think'
import { useShow } from '../table/useShow'
// The table layout. To swap it, change this one line to another component from ./layouts.
import { WarotTable as Table } from './layouts/WarotTable'
import { TablePanel } from './Panels'
import { playWarot } from './shows'
import { act, botMove, newGame, RIVAL, useWarot, YOU } from './store'
import type { PanelName, WarotScene } from './tableData'
import { useTable } from './useTable'
import './warot.css'

/** The bot puts its opening card down shortly after each of yours. */
const placingTime = () => lasting(380 + Math.random() * 420)
/** Long enough to read two cards, if their show was cut short. */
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

  return game && <Playing key={game.id} state={game.state} order={game.order} isNew={game.isNew} />
}

const placed = (view: WarotView, seat: number) => view.players[seat].lanes.filter(Boolean).length
/** While opening cards go down the bot keeps one behind you, until you are done. */
const isBotsMove = (state: WarotState, view: WarotView) =>
  warot.waitingFor(state).includes(RIVAL) &&
  (state.phase !== 'placing' || placed(view, YOU) > placed(view, RIVAL) || placed(view, YOU) === view.opening[YOU])

/** The table before the first cards are dealt. */
const beforeDeal = (view: WarotView): WarotScene => ({
  ...view,
  say: '',
  hand: [],
  actions: [],
  log: [],
  players: view.players.map((player) => ({ ...player, cardsInDeck: player.cardsInDeck + player.cardsInHand, cardsInHand: 0 })),
})

function Playing({ state, order, isNew }: { state: WarotState; order: string[]; isNew: boolean }) {
  const [box, screen] = useScreen()
  const [open, setOpen] = useState<PanelName | null>(null)
  const latest: WarotScene = useMemo(() => warot.viewFor(state, YOU), [state])
  const { view, busy } = useShow(latest, playWarot, isNew ? beforeDeal(latest) : undefined)

  // The bot waits until everything has been shown, and while something covers the table, so no move is missed.
  useEffect(() => {
    if (open || busy || !isBotsMove(state, latest)) return
    const choices = warot.viewFor(state, RIVAL).actions.length
    const timer = window.setTimeout(botMove, state.phase === 'placing' ? placingTime() : thinkingTime(choices / 30))
    return () => window.clearTimeout(timer)
  }, [state, latest, open, busy])

  // The show already gave time to read both cards. If it was cut short they stay up for a moment.
  const isReading = latest.pending?.type === 'look' && latest.pending.why === 'fight' && latest.pending.seats.includes(YOU)
  const wasShown = view.pending === null
  useEffect(() => {
    if (open || busy || !isReading) return
    const timer = window.setTimeout(() => act({ type: 'seen', seat: YOU }), wasShown ? 0 : READ_PAUSE)
    return () => window.clearTimeout(timer)
  }, [isReading, wasShown, open, busy])

  const { data, actions } = useTable(view, busy, order, {
    openPanel: setOpen,
    // Whatever is still being destroyed is cut short. The rules have already put it where it goes.
    next: () => {
      stopShows()
      if (state.phase === 'gameOver') newGame()
      else act({ type: 'nextRound' })
    },
  })

  return (
    <main className="warot-table">
      <h1 className="sr-only">Warot</h1>
      <div ref={box} className="table-room">
        {screen && <Table data={data} actions={actions} covered={open !== null} screen={screen} />}
      </div>
      {screen && open && (
        <TablePanel panel={open} data={data} screen={screen} onClose={() => setOpen(null)} onNewGame={() => newGame()} onLeave={() => goBack({ screen: 'menu' })} />
      )}
    </main>
  )
}
