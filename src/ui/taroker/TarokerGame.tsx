import { useEffect, useState } from 'react'
import { everyPlayingCard } from '../../engine/cards'
import { chooseMove } from '../../games/taroker/bots'
import { taroker, type TarokerState } from '../../games/taroker/rules'
import { useDeckImages } from '../cards/looks'
import { go, goBack } from '../router'
// The table layout. To swap it, change this one line to another component from ./layouts.
import { SidePanels as Table } from './layouts/SidePanels'
import { MenuPanel, PlayerPanel, RoundEnd } from './Panels'
import { Setup } from './Setup'
import { act, leaveGame, newGame, useTaroker, YOU } from './store'
import { useTable } from './useTable'
import './taroker.css'

/** Long enough to read a bot's move before the next one. */
const BOT_PAUSE = 1400
/** Time to see the last hand of a round before the results cover it. */
const END_PAUSE = 1600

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

type Open = { panel: 'menu' } | { panel: 'player'; seat: number } | null

function Playing({ state }: { state: TarokerState }) {
  const [open, setOpen] = useState<Open>(null)
  const [endPauseOver, setEndPauseOver] = useState(false)
  const { phase } = state

  // Bots wait while something covers the table, so no move is missed.
  useEffect(() => {
    if (open) return
    const seat = taroker.toAct(state)
    if (seat === null || seat === YOU) return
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
  const table = useTable(view, {
    openMenu: () => setOpen({ panel: 'menu' }),
    openPlayer: (seat) => setOpen({ panel: 'player', seat }),
  })
  // The phase is checked too: when the next round starts, the pause is only reset after one more draw.
  const showEnd = endPauseOver && phase !== 'playing'
  const close = () => setOpen(null)

  return (
    <main className="taroker-table">
      <h1 className="sr-only">Taroker</h1>
      <Table {...table} covered={open !== null || showEnd} />
      {showEnd && !open && (
        <RoundEnd
          key={`${view.round}.${view.tiebreak}`}
          view={view}
          onNext={() => act({ type: 'nextRound' })}
          onAgain={() => newGame(view.players.length - 1)}
          onLeave={() => {
            leaveGame()
            go({ screen: 'menu' }, { replace: true })
          }}
        />
      )}
      {open?.panel === 'player' && <PlayerPanel player={view.players[open.seat]} onClose={close} />}
      {open?.panel === 'menu' && (
        <MenuPanel onClose={close} onNewGame={leaveGame} onLeave={() => goBack({ screen: 'menu' })} />
      )}
    </main>
  )
}
