import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { TAROTS, THEME_TEXTS, THEMED_TAROTS } from '../../data'
import { everyPlayingCard, SUITS } from '../../engine/cards'
import { chooseMove, difficulty } from '../../games/taroker/bots'
import { taroker } from '../../games/taroker/rules'
import type { RitualId, TarokerState } from '../../games/taroker/state'
import { asset } from '../assets'
import { Card } from '../cards/Card'
import { useDeckImages } from '../cards/looks'
import { level, stopShows } from '../feel/run'
import { fetchPictures } from '../feel/shapes'
import { vividness } from '../feel/sky'
import { fetchThemePictures } from './effects/themeShow'
import { go, goBack, type SetupPage } from '../router'
import { useAtTable, withNames } from '../table/people'
import { useScreen } from '../table/screen'
import { thinkingTime } from '../table/think'
import { useShow } from '../table/useShow'
import { SuitMark } from './layouts/Burdens'
import { OpenHand } from './layouts/OpenHand'
import { SkyBehind } from './layouts/Sky'
// The table layout. To swap it, change this one line to another component from ./layouts.
import { TarokerTable as Table } from './layouts/TarokerTable'
import { TablePanel } from './Panels'
import { burdenArt } from './pieces'
import { Setup } from './setup/Setup'
import { playTaroker } from './shows'
import { sceneOf, undealt } from './sight'
import { act, isUnseen, newGame, seen, useTaroker, YOU } from './store'
import { isAtAltar, stillChoosing, type PanelName, type TarokerScene } from './tableData'
import { isChoosingTime, useChoosingBots } from './useChoosingBots'
import { useTable } from './useTable'
import './taroker.css'
import '../feel/tarots.css'
import '../feel/burdens.css'

export function TarokerGame({ setup }: { setup?: SetupPage | 'all' }) {
  const game = useTaroker()

  // Fetch every card picture up front, so none pops in late on a slow connection.
  const images = useDeckImages()
  useEffect(() => {
    for (const card of everyPlayingCard()) new Image().src = images.front('taroker', card)
    for (const { art } of TAROTS.taroker) new Image().src = asset(art)
    for (const { id } of THEME_TEXTS) new Image().src = burdenArt(`figure-${id}`)
    fetchPictures()
    fetchThemePictures()
    // Only needed once per visit.
  }, [])

  // A game that is going on waits while the settings for a new one are open.
  return game && !setup ? (
    <>
      <Playing key={game.id} id={game.id} state={game.state} order={game.order} closed={game.closed} />
      <Wardrobe />
    </>
  ) : (
    <Setup page={setup === 'all' || !setup ? null : setup} />
  )
}

/** Every Tarot's face and the marks of the suits, never seen here: the shows make copies of them. */
const Wardrobe = memo(() => (
  <div className="wardrobe" aria-hidden="true">
    {[...TAROTS.taroker, ...THEMED_TAROTS].map((tarot) => (
      <div key={tarot.id} data-face={tarot.id}>
        <Card item={{ kind: 'tarot', id: tarot.id, tarot }} game="taroker" decorative />
      </div>
    ))}
    {SUITS.map((suit) => (
      <i key={suit} data-suit={suit}>
        <SuitMark suit={suit} />
      </i>
    ))}
  </div>
))

const NONE: RitualId[] = []

function Playing({ id, state, order, closed }: { id: number; state: TarokerState; order: string[]; closed: RitualId[] }) {
  const [box, screen] = useScreen()
  /** What is over the table: a panel, or a played hand by its id. */
  const [open, setOpen] = useState<{ panel: PanelName } | { hand: string } | null>(null)
  const people = useAtTable()
  const latest: TarokerScene = useMemo(() => sceneOf(withNames(taroker.viewFor(state, YOU))), [state, people])
  // With themes to choose, the first round is dealt after that. Without, it is dealt as soon as the table is there.
  const { view, busy } = useShow(latest, playTaroker, () => (isUnseen(id) && !latest.isUndealt ? undealt(latest) : null))
  useEffect(seen, [])

  // Bots wait until everything has been shown, and while something covers the table, so no move is missed.
  // Putting your hand in another order does not make them think any longer.
  const thinking = useRef<{ about: unknown[]; since: number }>({ about: [], since: 0 })
  useEffect(() => {
    if (open || busy || isChoosingTime(state)) return
    const [seat] = taroker.waitingFor(state)
    if (seat === undefined || seat === YOU) return
    const bots = taroker.viewFor(state, seat)
    const about = [state.log, state.pending, state.soFar, seat]
    const now = performance.now()
    if (about.some((each, i) => each !== thinking.current.about[i])) thinking.current = { about, since: now }
    const timer = window.setTimeout(() => act(chooseMove(bots)), Math.max(0, thinkingTime(difficulty(bots)) - (now - thinking.current.since)))
    return () => window.clearTimeout(timer)
  }, [state, open, busy])
  useChoosingBots(state, open === null && (isAtAltar(view) || stillChoosing(view).length > 0))

  const close = () => setOpen(null)
  const { data, actions } = useTable(view, busy, order, level() ? closed : NONE, {
    // Whatever is still being destroyed is cut short. The rules have already put it where it goes.
    next: () => {
      stopShows()
      if (state.phase === 'gameOver') newGame(state.players.length - 1, state.settings)
      else act({ type: 'nextRound' })
    },
    openPanel: (panel) => setOpen({ panel }),
    openHand: (hand) => setOpen({ hand }),
    closeAll: close,
  })
  const owner = open && 'hand' in open ? data.players.find(({ hands }) => hands.some(({ id }) => id === open.hand)) : undefined
  const hand = owner?.hands.find(({ id }) => open && 'hand' in open && id === open.hand)

  return (
    <main className="taroker-table" style={data.sky ? ({ '--bg': `hsl(${data.sky.hue} ${48 * vividness(data.sky.saturation)}% 7%)` } as CSSProperties) : undefined}>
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
          scene={view}
          screen={screen}
          onTake={actions.take}
          onClose={close}
          onOpen={(panel) => setOpen({ panel })}
          onNewGame={() => go({ screen: 'play', game: 'taroker', setup: 'all' })}
          onLeave={() => goBack({ screen: 'menu' })}
        />
      )}
    </main>
  )
}
