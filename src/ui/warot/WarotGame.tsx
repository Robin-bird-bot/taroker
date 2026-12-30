import { memo, useEffect, useEffectEvent, useMemo, useState, type ReactNode } from 'react'
import { TAROTS } from '../../data'
import { everyPlayingCard } from '../../engine/cards'
import { warot } from '../../games/warot/rules'
import type { WarotState } from '../../games/warot/state'
import type { WarotView } from '../../games/warot/view'
import { asset } from '../assets'
import { useDeckImages } from '../cards/looks'
import { EmberSpace } from '../door/Backdrop'
import { useMusic } from '../feel/music'
import { stopShows } from '../feel/run'
import { fetchPictures } from '../feel/shapes'
import { goOnFromResult, hasShown, sayReady, sendMove, type OnTable } from '../online'
import { goBack } from '../router'
import { sitAlone, useAtTable, withNames } from '../table/people'
import { useScreen, type Screen } from '../table/screen'
import { placingTime, thinkingTime } from '../table/think'
import { useShow } from '../table/useShow'
import { CardsScreen } from './between/CardsScreen'
import { PickScreen } from './between/PickScreen'
import { TarotsScreen } from './between/TarotsScreen'
import { Duel } from './Duel'
import { tarotInfo } from './info'
// The table layout. To swap it, change this one line to another component from ./layouts.
import { WarotTable as Table } from './layouts/WarotTable'
import { meetingOf } from './meeting'
import { TablePanel } from './Panels'
import { fetchArt } from './pieces/art'
import { TarotCard } from './pieces/TarotCard'
import { playWarot } from './shows'
import type { WarotSource } from './source'
import { act, arrangeHand, botMove, goOn, newGame, RIVAL, useWarot, YOU } from './store'
import type { PanelName, Side, TableActions, TableData, WarotScene } from './tableData'
import { useTable } from './useTable'
import './warot.css'
import '../feel/tarots.css'

/** Long enough to read two cards, if their show was cut short. */
const READ_PAUSE = 2200
/** Another move was still on its way. */
const AGAIN = 200

/** Fetches every card picture up front, so none pops in late on a slow connection. Only needed once per visit. */
function usePictures() {
  const images = useDeckImages()
  useEffect(() => {
    for (const card of everyPlayingCard()) new Image().src = images.front('warot', card)
    for (const { art } of TAROTS.warot) new Image().src = asset(art)
    fetchArt()
    fetchPictures()
  }, [])
}

/** What is going on at the table, for whoever moves the other player. */
interface Rest {
  /** Something is being shown. */
  isBusy: boolean
  /** Something is open over the table. */
  isCovered: boolean
}

// ---------- On this device ----------

export function WarotGame() {
  const game = useWarot()
  useState(() => sitAlone('warot'))
  useEffect(() => {
    if (!game) newGame()
  }, [game])
  usePictures()
  return (
    game && (
      <>
        <OnThisDevice key={game.id} state={game.state} order={game.order} haveMet={game.haveMet} />
        <Wardrobe />
      </>
    )
  )
}

function OnThisDevice({ state, order, haveMet }: { state: WarotState; order: string[]; haveMet: boolean }) {
  const view = useMemo(() => warot.viewFor(state, YOU), [state])
  const source: WarotSource = {
    view, order, act,
    arrange: arrangeHand,
    waits: true,
    next: () => newGame(),
    ready: !haveMet || state.phase === 'roundEnd' ? [false, true] : null,
    goOn,
    newGame: () => newGame(),
    leave: () => goBack({ screen: 'game', game: 'warot' }),
  }
  return <Playing source={source} others={(rest) => <Bot state={state} view={view} {...rest} />} />
}

const placed = (view: WarotView, seat: number) => view.players[seat].lanes.filter(Boolean).length
/** While opening cards go down the bot keeps one behind you, until you are done. */
const isBotsMove = (state: WarotState, view: WarotView) =>
  warot.waitingFor(state).includes(RIVAL) &&
  (state.phase !== 'placing' || placed(view, YOU) > placed(view, RIVAL) || placed(view, YOU) === view.opening[YOU])

/** The computer player of this device. It waits until everything has been shown, and while something covers the table, so no move is missed. */
function Bot({ state, view, isBusy, isCovered }: Rest & { state: WarotState; view: WarotView }) {
  useEffect(() => {
    if (isCovered || isBusy || !isBotsMove(state, view)) return
    const choices = warot.viewFor(state, RIVAL).actions.length
    const timer = window.setTimeout(botMove, state.phase === 'playing' ? thinkingTime(choices / 30) : placingTime())
    return () => window.clearTimeout(timer)
  }, [state, view, isCovered, isBusy])
  return null
}

// ---------- In a room ----------

export function WarotInRoom({ table, onLeave }: { table: OnTable; onLeave: () => void }) {
  usePictures()
  return (
    <>
      <FromRoom key={table.id} table={table} onLeave={onLeave} />
      <Wardrobe />
    </>
  )
}

function FromRoom({ table: { sight, news }, onLeave }: { table: OnTable; onLeave: () => void }) {
  const view = sight.view as unknown as WarotView
  // Every round deals a fresh hand, and a fresh hand has no order yet.
  const [{ round, order }, setKept] = useState<{ round: number; order: string[] }>({ round: view.round, order: [] })
  const source: WarotSource = {
    view,
    order: round === view.round ? order : [],
    act: sendMove,
    arrange: (next) => setKept({ round: view.round, order: next }),
    waits: false,
    next: goOnFromResult,
    ready: news.ready,
    goOn: () => void sayReady(),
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

// ---------- The table ----------

function Playing({ source, others }: { source: WarotSource; others: (rest: Rest) => ReactNode }) {
  const [box, screen] = useScreen()
  /** What is over the table: a panel, or all of a player's Tarots. */
  const [open, setOpen] = useState<{ panel: PanelName } | { tarots: Side } | null>(null)
  const people = useAtTable()
  useMusic('table-warot')
  const { view: given } = source
  const newest: WarotScene = useMemo(() => withNames(given), [given, people])
  /** Before the game, and after every round but the last. The table stays as it is behind it, even if the game has gone on. */
  const [meeting, setMeeting] = useState(() => (source.ready && (given.round === 0 || source.ready[given.you]) ? meetingOf(newest) : null))
  const latest = meeting?.view ?? newest
  const { view, busy } = useShow(latest, playWarot)

  // The show already gave time to read both cards. If it was cut short they stay up for a moment.
  const isReading = latest.pending?.type === 'look' && latest.pending.why === 'fight' && latest.pending.seats.includes(latest.you)
  const wasShown = view.pending === null
  const hasRead = useEffectEvent(() => source.act({ type: 'seen', seat: latest.you }))
  const isStopped = open !== null && source.waits
  useEffect(() => {
    if (isStopped || busy || !isReading) return
    let timer = window.setTimeout(function tell() {
      if (!hasRead()) timer = window.setTimeout(tell, AGAIN)
    }, wasShown ? 0 : READ_PAUSE)
    return () => window.clearTimeout(timer)
  }, [latest, isReading, wasShown, isStopped, busy])

  const close = () => setOpen(null)
  const { data, actions } = useTable(view, busy, source, {
    openPanel: (panel) => setOpen({ panel }),
    openTarots: (tarots) => setOpen({ tarots }),
    // Whatever is still being destroyed is cut short. The rules have already put it where it goes.
    next: () => {
      stopShows()
      if (latest.phase === 'roundEnd') setMeeting(meetingOf(latest))
      else source.next()
    },
  })

  return (
    <main className="warot-table">
      <h1 className="sr-only">Warot</h1>
      <EmberSpace />
      <div ref={box} className="table-room">
        {screen && <Table data={meeting ? { ...data, ending: null } : data} actions={actions} covered={open !== null || meeting !== null || data.step !== null} screen={screen} />}
      </div>
      {screen && !meeting && <Between data={data} screen={screen} round={view.round} you={view.you} act={source.act} onMenu={() => setOpen({ panel: 'menu' })} />}
      {meeting && (
        <Duel
          {...meeting}
          ready={source.ready && [source.ready[latest.you], source.ready[1 - latest.you]]}
          isShared={!source.waits}
          covered={open !== null}
          onReady={source.goOn}
          onMenu={() => setOpen({ panel: 'menu' })}
          onDone={() => setMeeting(null)}
        />
      )}
      {screen && open && 'tarots' in open && <Owned side={open.tarots} data={data} actions={actions} screen={screen} onClose={close} />}
      {screen && open && 'panel' in open && (
        <TablePanel
          panel={open.panel}
          view={view}
          data={data}
          screen={screen}
          onClose={close}
          onOpen={(panel) => setOpen({ panel })}
          onNewGame={source.newGame ?? undefined}
          onLeave={() => {
            close()
            source.leave()
          }}
        />
      )}
      {others({ isBusy: busy || meeting !== null, isCovered: open !== null || meeting !== null })}
    </main>
  )
}

/** What you do before a round begins, on a screen over the table. */
function Between({ data, screen, round, you, act, onMenu }: { data: TableData; screen: Screen; round: number; you: number; act: WarotSource['act']; onMenu: () => void }) {
  const { step, players } = data
  const shared = { screen, onMenu }
  if (step?.type === 'pick') {
    const key = [round, ...step.options.map(({ tarot, perk }) => tarot?.id ?? perk?.key)].join()
    return <PickScreen key={key} title={step.title} options={step.options} player={players.you} onTake={(option) => act({ type: 'pick', seat: you, option })} {...shared} />
  }
  if (step?.type === 'cards') {
    const take = (card: string | null) => {
      if (step.id === 'judge') act({ type: 'judge', seat: you, card })
      else if (card) act({ type: 'takeBack', seat: you, card })
    }
    return <CardsScreen key={step.id} step={step} onTake={take} {...shared} />
  }
  if (step?.type === 'arrange') {
    return <TarotsScreen title="Tarots and perks" player={players.you} arranging={step} onArrange={(action) => act({ ...action, seat: you })} {...shared} />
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
