import { memo, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { TAROTS } from '../../data'
import { everyPlayingCard } from '../../engine/cards'
import { chooseMove, difficulty } from '../../games/taroker/bots'
import { taroker } from '../../games/taroker/rules'
import type { RitualId, TarokerState } from '../../games/taroker/state'
import type { TarokerView } from '../../games/taroker/view'
import { asset } from '../assets'
import { Card } from '../cards/Card'
import { useDeckImages } from '../cards/looks'
import { level, stopShows } from '../feel/run'
import { fetchPictures } from '../feel/shapes'
import { goBack } from '../router'
import { useScreen } from '../table/screen'
import { thinkingTime } from '../table/think'
import { useShow } from '../table/useShow'
import { OpenHand } from './layouts/OpenHand'
import { SkyBehind } from './layouts/Sky'
// The table layout. To swap it, change this one line to another component from ./layouts.
import { TarokerTable as Table } from './layouts/TarokerTable'
import { TablePanel } from './Panels'
import { Setup } from './Setup'
import { playTaroker } from './shows'
import { act, leaveGame, newGame, useTaroker, YOU } from './store'
import { isAtAltar, stillChoosing, type PanelName, type TarokerScene } from './tableData'
import { isChoosingTime, useChoosingBots } from './useChoosingBots'
import { useTable } from './useTable'
import './taroker.css'
import '../feel/tarots.css'

export function TarokerGame() {
  const game = useTaroker()

  // Fetch every card picture up front, so none pops in late on a slow connection.
  const images = useDeckImages()
  useEffect(() => {
    for (const card of everyPlayingCard()) new Image().src = images.front('taroker', card)
    for (const { art } of TAROTS.taroker) new Image().src = asset(art)
    fetchPictures()
    // Only needed once per visit.
  }, [])

  return game ? (
    <>
      <Playing key={game.id} state={game.state} order={game.order} closed={game.closed} isNew={game.isNew} />
      <Wardrobe />
    </>
  ) : (
    <Setup />
  )
}

/** Every Tarot's face, never seen here: the shows make copies of them. */
const Wardrobe = memo(() => (
  <div className="wardrobe" aria-hidden="true">
    {TAROTS.taroker.map((tarot) => (
      <div key={tarot.id} data-face={tarot.id}>
        <Card item={{ kind: 'tarot', id: tarot.id, tarot }} game="taroker" decorative />
      </div>
    ))}
  </div>
))

/** The table before the first cards are dealt. */
const beforeDeal = (view: TarokerView): TarokerScene => ({
  ...view,
  isUndealt: true,
  isSkyHidden: true,
  hand: [],
  tarots: [],
  players: view.players.map((player, seat) => (seat === view.you ? { ...player, cardsToDraw: player.cardsToDraw + view.hand.length } : player)),
})

const NONE: RitualId[] = []

function Playing({ state, order, closed, isNew }: { state: TarokerState; order: string[]; closed: RitualId[]; isNew: boolean }) {
  const [box, screen] = useScreen()
  /** What is over the table: a panel, or a played hand by its id. */
  const [open, setOpen] = useState<{ panel: PanelName } | { hand: string } | null>(null)
  const latest: TarokerScene = useMemo(() => taroker.viewFor(state, YOU), [state])
  const { view, busy } = useShow(latest, playTaroker, isNew ? beforeDeal(latest) : undefined)

  // Bots wait until everything has been shown, and while something covers the table, so no move is missed.
  useEffect(() => {
    if (open || busy || isChoosingTime(state)) return
    const [seat] = taroker.waitingFor(state)
    if (seat === undefined || seat === YOU) return
    const bots = taroker.viewFor(state, seat)
    const timer = window.setTimeout(() => act(chooseMove(bots)), thinkingTime(difficulty(bots)))
    return () => window.clearTimeout(timer)
  }, [state, open, busy])
  useChoosingBots(state, open === null && (isAtAltar(view) || stillChoosing(view).length > 0))

  const close = () => setOpen(null)
  const { data, actions } = useTable(view, busy, order, level() ? closed : NONE, {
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
    <main className="taroker-table" style={data.sky ? ({ '--bg': `hsl(${data.sky.hue} 48% 7%)` } as CSSProperties) : undefined}>
      <h1 className="sr-only">Taroker</h1>
      {screen && <SkyBehind sky={data.sky} screen={screen} />}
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
          onOpen={(panel) => setOpen({ panel })}
          onNewGame={leaveGame}
          onLeave={() => goBack({ screen: 'menu' })}
        />
      )}
    </main>
  )
}
