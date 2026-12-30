import { memo, useEffect, useMemo, useState } from 'react'
import { TAROTS } from '../../data'
import { everyPlayingCard } from '../../engine/cards'
import { warot } from '../../games/warot/rules'
import type { WarotState } from '../../games/warot/state'
import type { WarotView } from '../../games/warot/view'
import { asset } from '../assets'
import { useDeckImages } from '../cards/looks'
import { lasting, stopShows } from '../feel/run'
import { fetchPictures } from '../feel/shapes'
import { goBack } from '../router'
import { useAtTable, withNames } from '../table/people'
import { useScreen, type Screen } from '../table/screen'
import { thinkingTime } from '../table/think'
import { useShow } from '../table/useShow'
import { CardsScreen } from './between/CardsScreen'
import { PickScreen } from './between/PickScreen'
import { TarotsScreen } from './between/TarotsScreen'
import { tarotInfo } from './info'
// The table layout. To swap it, change this one line to another component from ./layouts.
import { WarotTable as Table } from './layouts/WarotTable'
import { TablePanel } from './Panels'
import { fetchArt } from './pieces/art'
import { TarotCard } from './pieces/TarotCard'
import { playWarot } from './shows'
import { act, botMove, newGame, RIVAL, useWarot, YOU } from './store'
import type { PanelName, Side, TableActions, TableData, WarotScene } from './tableData'
import { useTable } from './useTable'
import './warot.css'
import '../feel/tarots.css'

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
    for (const { art } of TAROTS.warot) new Image().src = asset(art)
    fetchArt()
    fetchPictures()
    // Only needed once per visit.
  }, [])

  return (
    game && (
      <>
        <Playing key={game.id} state={game.state} order={game.order} />
        <Wardrobe />
      </>
    )
  )
}

/** Every Tarot's face, never seen here: the shows make copies of them. */
const Wardrobe = memo(() => (
  <div className="wardrobe" aria-hidden="true">
    {TAROTS.warot.map(({ id }) => (
      <div key={id} data-face={id}>
        <TarotCard tarot={tarotInfo({ id: id as never, perks: [] })} />
      </div>
    ))}
  </div>
))

const placed = (view: WarotView, seat: number) => view.players[seat].lanes.filter(Boolean).length
/** While opening cards go down the bot keeps one behind you, until you are done. */
const isBotsMove = (state: WarotState, view: WarotView) =>
  warot.waitingFor(state).includes(RIVAL) &&
  (state.phase !== 'placing' || placed(view, YOU) > placed(view, RIVAL) || placed(view, YOU) === view.opening[YOU])

function Playing({ state, order }: { state: WarotState; order: string[] }) {
  const [box, screen] = useScreen()
  /** What is over the table: a panel, or all of a player's Tarots. */
  const [open, setOpen] = useState<{ panel: PanelName } | { tarots: Side } | null>(null)
  const people = useAtTable()
  const latest: WarotScene = useMemo(() => withNames(warot.viewFor(state, YOU)), [state, people])
  const { view, busy } = useShow(latest, playWarot)

  // The bot waits until everything has been shown, and while something covers the table, so no move is missed.
  useEffect(() => {
    if (open || busy || !isBotsMove(state, latest)) return
    const choices = warot.viewFor(state, RIVAL).actions.length
    const timer = window.setTimeout(botMove, state.phase === 'playing' ? thinkingTime(choices / 30) : placingTime())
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

  const close = () => setOpen(null)
  const { data, actions } = useTable(view, busy, order, {
    openPanel: (panel) => setOpen({ panel }),
    openTarots: (tarots) => setOpen({ tarots }),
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
        {screen && <Table data={data} actions={actions} covered={open !== null || data.step !== null} screen={screen} />}
      </div>
      {screen && <Between data={data} screen={screen} round={view.round} onMenu={() => setOpen({ panel: 'menu' })} />}
      {screen && open && 'tarots' in open && <Owned side={open.tarots} data={data} actions={actions} screen={screen} onClose={close} />}
      {screen && open && 'panel' in open && (
        <TablePanel
          panel={open.panel}
          view={view}
          data={data}
          screen={screen}
          onClose={close}
          onOpen={(panel) => setOpen({ panel })}
          onNewGame={() => newGame()}
          onLeave={() => goBack({ screen: 'menu' })}
        />
      )}
    </main>
  )
}

/** What you do before a round begins, on a screen over the table. */
function Between({ data, screen, round, onMenu }: { data: TableData; screen: Screen; round: number; onMenu: () => void }) {
  const { step, players } = data
  const shared = { screen, onMenu }
  if (step?.type === 'pick') {
    const key = [round, ...step.options.map(({ tarot, perk }) => tarot?.id ?? perk?.key)].join()
    return <PickScreen key={key} title={step.title} options={step.options} player={players.you} onTake={(option) => act({ type: 'pick', seat: YOU, option })} {...shared} />
  }
  if (step?.type === 'cards') {
    const take = (card: string | null) => {
      if (step.id === 'judge') act({ type: 'judge', seat: YOU, card })
      else if (card) act({ type: 'takeBack', seat: YOU, card })
    }
    return <CardsScreen key={step.id} step={step} onTake={take} {...shared} />
  }
  if (step?.type === 'arrange') {
    return <TarotsScreen title="Tarots and perks" player={players.you} arranging={step} onArrange={(action) => act({ ...action, seat: YOU })} {...shared} />
  }
  return null
}

/** All of a player's Tarots and perks, opened during a round. */
function Owned({ side, data, actions, screen, onClose }: { side: Side; data: TableData; actions: TableActions; screen: Screen; onClose: () => void }) {
  const player = data.players[side]
  const use = (tarot: string) => {
    onClose()
    actions.useTarot(tarot)
  }
  return <TarotsScreen title={side === 'you' ? 'Your Tarots' : player.name} player={player} screen={screen} uses={side === 'you' ? data.uses : []} onUse={use} onClose={onClose} />
}
