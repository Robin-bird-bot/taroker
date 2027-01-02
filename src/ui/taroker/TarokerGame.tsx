import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { RITUALS, TAROTS, THEME_TEXTS, THEMED_TAROTS } from '../../data'
import { SKIES } from '../../data/skies'
import { everyPlayingCard, SUITS } from '../../engine/cards'
import { taroker } from '../../games/taroker/rules'
import type { TarokerState } from '../../games/taroker/state'
import type { TarokerView } from '../../games/taroker/view'
import { asset } from '../assets'
import { Card } from '../cards/Card'
import { useDeckImages } from '../cards/looks'
import { musicOfSky, useMusic } from '../feel/music'
import { level, stopShows } from '../feel/run'
import { fetchPictures } from '../feel/shapes'
import { vividness } from '../feel/sky'
import { raiseTheirs } from './effects/theirs'
import { fetchThemePictures } from './effects/themeShow'
import { goOnFromResult, hasShown, onRaised, sayRaised, sendMove, type OnTable } from '../online'
import { useTelling } from '../report/atTable'
import { useIsReporting } from '../report/store'
import { go, goOn, type SetupPage } from '../router'
import { rollComputers, sitAlone, useAtTable, withNames } from '../table/people'
import { EarnedAlone } from '../profile/Earned'
import { Reactions } from '../table/Reactions'
import { useScreen } from '../table/screen'
import { useShow } from '../table/useShow'
import { keepUp, orderFor, stillHeld, type Kept } from './handOrder'
import { SuitMark } from './layouts/Burdens'
import { OpenHand } from './layouts/OpenHand'
import { SkyBehind } from './layouts/Sky'
// The table layout. To swap it, change this one line to another component from ./layouts.
import { TarokerTable as Table } from './layouts/TarokerTable'
import { TablePanel } from './Panels'
import { burdenArt, skyArt } from './pieces'
import { Setup } from './setup/Setup'
import { isRearranged, playTaroker } from './shows'
import { movesSaid } from './said'
import { sceneOf, undealt } from './sight'
import type { TarokerSource } from './source'
import { act, arrangeHand, beginToThink, botMove, hesitation, isUnseen, newGame, runOut, seen, turnOver, useTaroker, YOU } from './store'
import { isAtAltar, stillChoosing, type PanelName, type TarokerScene } from './tableData'
import { isChoosingTime, useChoosingBots } from './useChoosingBots'
import { useTable } from './useTable'
import './taroker.css'
import '../feel/tarots.css'
import '../feel/burdens.css'

/** What can turn up later waits so long, so the first round's pictures are not held up. */
const AFTER_THE_FIRST = 3000

/** Fetches every picture up front, so none pops in late on a slow connection, or is missing without one. Only needed once per visit. */
function usePictures() {
  const images = useDeckImages()
  useEffect(() => {
    for (const card of everyPlayingCard()) new Image().src = images.front('taroker', card)
    for (const { art } of TAROTS.taroker) new Image().src = asset(art)
    for (const { id } of THEME_TEXTS) new Image().src = burdenArt(`figure-${id}`)
    fetchPictures()
    fetchThemePictures()
    const timer = window.setTimeout(() => {
      for (const { art } of RITUALS) new Image().src = asset(`art/${art}`)
      for (const { figure } of SKIES) if (figure) for (const part of ['-shadow', '-figure'] as const) new Image().src = skyArt(figure, part)
    }, AFTER_THE_FIRST)
    return () => window.clearTimeout(timer)
  }, [])
}

/** What is going on at the table, for whoever moves the other players. */
interface Rest {
  /** Something is being shown. */
  isBusy: boolean
  /** Something is open over the table. */
  isCovered: boolean
  scene: TarokerScene
}

// ---------- On this device ----------

export function TarokerGame({ setup }: { setup?: SetupPage | 'all' }) {
  const game = useTaroker()
  useState(() => sitAlone('taroker'))
  usePictures()
  // A game that is going on waits while the settings for a new one are open.
  return game && !setup ? (
    <>
      <EarnedAlone slot="taroker">
        <OnThisDevice key={game.id} {...game} />
      </EarnedAlone>
      <Wardrobe />
    </>
  ) : (
    <Setup page={setup === 'all' || !setup ? null : setup} />
  )
}

function OnThisDevice({ id, state, order, closed }: Kept & { id: number; state: TarokerState }) {
  const view = useMemo(() => taroker.viewFor(state, YOU), [state])
  useEffect(seen, [])
  const source: TarokerSource = {
    view, order, closed, act, turnOver, runOut,
    isNew: isUnseen(id),
    left: null,
    arrange: arrangeHand,
    next: () => {
      if (state.phase === 'gameOver') newGame(state.players.length - 1, state.settings, undefined, state.settings.decks)
      else act({ type: 'nextRound' })
    },
    newGame: () => {
      rollComputers()
      go({ screen: 'play', game: 'taroker', setup: 'all' })
    },
    leave: () => goOn({ screen: 'game', game: 'taroker' }),
  }
  return <Playing source={source} others={(rest) => <Bots state={state} {...rest} />} />
}

/** The computer players of this device. They wait until everything has been shown, and while something covers the table, so no move is missed. */
function Bots({ state, isBusy, isCovered: hasWindow, scene }: Rest & { state: TarokerState }) {
  const isReporting = useIsReporting()
  const isCovered = hasWindow || isReporting
  // Putting your hand in another order does not make them think any longer.
  const thinking = useRef<{ about: unknown[]; until: number }>({ about: [], until: 0 })
  useEffect(() => {
    if (isCovered || isBusy || isChoosingTime(state)) return
    const [seat] = taroker.waitingFor(state)
    if (seat === undefined || seat === YOU) return
    const about = [state.log, state.pending, state.soFar, seat]
    const now = performance.now()
    if (about.some((each, i) => each !== thinking.current.about[i])) thinking.current = { about, until: now + hesitation(seat) }
    beginToThink(seat)
    const timer = window.setTimeout(() => botMove(seat), Math.max(0, thinking.current.until - now))
    return () => window.clearTimeout(timer)
  }, [state, isCovered, isBusy])
  useChoosingBots(state, !isCovered && (isAtAltar(scene) || stillChoosing(scene).length > 0))
  return null
}

// ---------- In a room ----------

export function TarokerInRoom({ table, onLeave }: { table: OnTable; onLeave: () => void }) {
  usePictures()
  return (
    <>
      <FromRoom key={table.id} table={table} onLeave={onLeave} />
      <Wardrobe />
    </>
  )
}

function FromRoom({ table: { sight, isNew }, onLeave }: { table: OnTable; onLeave: () => void }) {
  const view = sight.view as unknown as TarokerView
  const [last, setLast] = useState<Kept & { view: TarokerView }>({ view, order: [], closed: isNew ? view.rituals : [] })
  const kept = last.view === view ? last : { view, ...keepUp(last, last.view, view) }
  if (kept !== last) setLast(kept)
  const [left] = useState(sight.left)
  const source: TarokerSource = {
    view, isNew, left,
    order: kept.order,
    closed: kept.closed,
    act: sendMove,
    turnOver: (ritual) => setLast((now) => ({ ...now, closed: now.closed.filter((id) => id !== ritual) })),
    // The room adds which seat it is, and decides what happens when nothing was picked.
    runOut: (wanted) => sendMove(wanted ?? { type: 'nothing' }, { isOut: true }),
    arrange: (order) => {
      sendMove({ type: 'arrange', seat: view.you, order: orderFor(view, order) }, { isQuiet: true })
      setLast((now) => ({ ...now, order: stillHeld(now.view, order) }))
    },
    raise: sayRaised,
    next: goOnFromResult,
    newGame: null,
    leave: onLeave,
  }
  return <Playing source={source} others={({ isBusy }) => <Shown sight={sight} isBusy={isBusy} />} />
}
/** Tells the room that everything up to here has been shown. */
function Shown({ sight, isBusy }: { sight: OnTable['sight']; isBusy: boolean }) {
  useEffect(() => {
    if (!isBusy) hasShown(sight.number)
  }, [sight, isBusy])
  return null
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

// ---------- The table ----------

const NONE: Kept['closed'] = []

function Playing({ source, others }: { source: TarokerSource; others: (rest: Rest) => ReactNode }) {
  const [box, screen] = useScreen()
  /** What is over the table: a panel, or a played hand by its id. */
  const [open, setOpen] = useState<{ panel: PanelName } | { hand: string } | null>(null)
  const people = useAtTable()
  const { view: given, isNew } = source
  const latest: TarokerScene = useMemo(() => sceneOf(withNames(given)), [given, people])
  // With themes to choose, the first round is dealt after that. Without, it is dealt as soon as the table is there.
  const { view, busy } = useShow(latest, playTaroker, { before: () => (isNew && !latest.isUndealt ? undealt(latest) : null), isNothing: isRearranged })

  const close = () => setOpen(null)
  const { data, actions } = useTable(view, busy, { ...source, closed: level() ? source.closed : NONE }, {
    // Whatever is still being destroyed is cut short. The rules have already put it where it goes.
    next: () => {
      stopShows()
      source.next()
    },
    leave: source.leave,
    openPanel: (panel) => setOpen({ panel }),
    openHand: (hand) => setOpen({ hand }),
    closeAll: close,
  })
  // In a room the others see which places you raise, in your own turn. Never Tarots, and never which cards.
  const { raise } = source
  const yours = data.hand.filter(({ special, isComing }) => !special && !isComing)
  const places = raise && data.turn?.isYours && !busy ? yours.flatMap(({ picked }, place) => (picked ? [place] : [])).join() : null
  const lastPlaces = useRef('')
  useEffect(() => {
    if (places === null) lastPlaces.current = ''
    else if (places !== lastPlaces.current) raise?.(places === '' ? [] : places.split(',').map(Number))
    if (places !== null) lastPlaces.current = places
  }, [places, raise])
  useEffect(() => (raise ? onRaised(raiseTheirs) : undefined), [raise])
  useTelling((moves) => movesSaid(view, moves))
  useMusic('table-taroker')
  // It has already changed if the Constellation has just arrived.
  const tier = data.sky?.tier
  useEffect(() => void (tier && musicOfSky(tier)), [tier])
  const owner = open && 'hand' in open ? data.players.find(({ hands }) => hands.some(({ id }) => id === open.hand)) : undefined
  const hand = owner?.hands.find(({ id }) => open && 'hand' in open && id === open.hand)

  return (
    <main className="taroker-table" style={data.sky ? ({ '--bg': `hsl(${data.sky.hue} ${48 * vividness(data.sky.saturation)}% 7%)` } as CSSProperties) : undefined}>
      <h1 className="sr-only">Taroker</h1>
      {screen && <SkyBehind sky={data.sky} screen={screen} />}
      <div ref={box} className="table-room">
        {screen && <Table data={data.timer ? { ...data, timer: { ...data.timer, left: source.left } } : data} actions={actions} covered={open !== null} screen={screen} />}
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
          onNewGame={source.newGame ?? undefined}
          onLeave={() => {
            close()
            source.leave()
          }}
        />
      )}
      {screen && <Reactions screen={screen} isBusy={busy || open !== null} spot={(at) => box.current?.querySelector(`[data-seat="${at}"] .portrait`) ?? null} />}
      {others({ isBusy: busy, isCovered: open !== null, scene: view })}
    </main>
  )
}
