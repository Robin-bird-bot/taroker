import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { TAROTS } from '../../data'
import { everyPlayingCard } from '../../engine/cards'
import { warot } from '../../games/warot/rules'
import type { WarotState } from '../../games/warot/state'
import type { TournamentView } from '../../games/warot/tournament'
import type { WarotView } from '../../games/warot/view'
import { asset } from '../assets'
import { useDeckImages } from '../cards/looks'
import { Alone } from '../door/Alone'
import { fetchPictures } from '../feel/shapes'
import { goOnFromResult, say, sayReady, sendMove, type OnTable } from '../online'
import { useIsReporting } from '../report/store'
import { go, goOn as goOnTo, type Route, type WarotPage } from '../router'
import { EarnedAlone } from '../profile/Earned'
import { sitAlone } from '../table/people'
import { biddingTime, browsingTime, placingTime } from '../table/think'
import { tarotInfo } from './info'
import { fetchArt } from './pieces/art'
import { TarotCard } from './pieces/TarotCard'
import { newOpponents } from './opponents'
import { Playing, type Rest } from './Playing'
import { Setup } from './setup/Setup'
import { Shown } from './Shown'
import type { WarotSource } from './source'
import { isTournament } from './tournament/boardData'
import * as alone from './tournament/store'
import { Tournament, type TournamentSource } from './tournament/Tournament'
import { act, arrangeHand, beginToThink, botMove, goOn, hesitation, newGame, RIVAL, useWarot, YOU } from './store'
import './warot.css'
import '../feel/tarots.css'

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

// ---------- On this device ----------

const TABLE: Route = { screen: 'play', game: 'warot', setup: 'all' }
const MENU: Route = { screen: 'game', game: 'warot' }
/** Back to the table with new computer players. The game that is going on waits until the new one begins. */
const toTable = () => {
  newOpponents()
  go(TABLE)
}

/** `setup`: the table for a new game is open, or its settings, and nothing has begun yet. */
export function WarotGame({ setup }: { setup?: WarotPage | 'settings' | 'all' }) {
  const game = useWarot()
  const tournament = alone.useTournament()
  usePictures()
  if (setup && setup !== 'all') return <Setup page={setup === 'settings' ? null : setup} />
  if (setup || (!game && !tournament)) return <Alone />
  return (
    <>
      <EarnedAlone slot={tournament ? 'tournament' : 'warot'}>
        {tournament ? <TournamentHere key={`many ${tournament.id}`} {...tournament} /> : <OnThisDevice key={game!.id} state={game!.state} order={game!.order} haveMet={game!.haveMet} />}
      </EarnedAlone>
      <Wardrobe />
    </>
  )
}

function OnThisDevice({ state, order, haveMet }: { state: WarotState; order: string[]; haveMet: boolean }) {
  useState(() => sitAlone('warot'))
  const view = useMemo(() => warot.viewFor(state, YOU), [state])
  const source: WarotSource = {
    view, order, act,
    arrange: arrangeHand,
    waits: true,
    next: () => newGame(undefined, undefined, state.settings?.decks),
    ready: !haveMet || state.phase === 'roundEnd' ? [false, true] : null,
    goOn,
    newGame: toTable,
    leave: () => goOnTo(MENU),
  }
  return <Playing source={source} others={(rest) => <Bot state={state} view={view} {...rest} />} />
}

function TournamentHere({ view, hand }: alone.AloneTournament) {
  useState(alone.openTournament)
  useEffect(() => {
    alone.openTournament()
    return alone.closeTournament
  }, [])
  const source: TournamentSource = {
    view,
    act: alone.act,
    watch: alone.lookInto,
    next: () => {
      newOpponents()
      goOnTo(TABLE)
    },
    waits: true,
    hand: { order: hand.round === view.round ? hand.order : [], arrange: alone.arrangeHand },
    newGame: toTable,
    leave: () => goOnTo(MENU),
    others: (rest) => <Telling {...rest} />,
  }
  return <Tournament source={source} />
}
/** Tells the computer players what is going on at the table. */
function Telling({ isBusy, isCovered: hasWindow }: Rest) {
  const isReporting = useIsReporting()
  const isCovered = hasWindow || isReporting
  useEffect(() => alone.report({ isBusy, isCovered }), [isBusy, isCovered])
  return null
}

/** The computer player of this device. It waits until everything has been shown, and while something covers the table, so no move is missed. */
function Bot({ state, view, isBusy, isCovered: hasWindow }: Rest & { state: WarotState; view: WarotView }) {
  const isReporting = useIsReporting()
  const isCovered = hasWindow || isReporting
  const { phase } = state
  // It waits for nobody with its opening cards, but takes its time while you still have some to put down.
  const isBeside = phase === 'placing' && warot.waitingFor(state).includes(YOU)
  const about = phase === 'placing' ? `${state.round} ${state.players[RIVAL].hand.length} ${isBeside}` : state
  const thought = useRef({ about: null as typeof about | null, at: 0 })
  useEffect(() => {
    if (isCovered || isBusy || !warot.waitingFor(state).includes(RIVAL)) return
    // What you put down in the meantime does not make it think again.
    if (thought.current.about !== about) thought.current = { about, at: performance.now() + timeFor(state, isBeside) }
    beginToThink()
    const timer = window.setTimeout(botMove, Math.max(0, thought.current.at - performance.now()))
    return () => window.clearTimeout(timer)
  }, [state, view, about, phase, isBeside, isCovered, isBusy])
  return null
}

function timeFor(state: WarotState, isBeside: boolean): number {
  const { phase, auction, players } = state
  if (phase === 'playing') return hesitation()
  if (phase === 'between' && auction) {
    if (auction.stage === 'bidding') return biddingTime(auction.laid)
    if (auction.stage === 'viewing') return browsingTime()
    // How it ended is for you to look at.
    if (players[RIVAL].todo[0]?.type === 'settled') return 0
  }
  return placingTime(isBeside)
}

// ---------- In a room ----------

export function WarotInRoom({ table, onLeave }: { table: OnTable; onLeave: () => void }) {
  usePictures()
  return (
    <>
      {isTournament(table.sight.view) ? <TournamentFromRoom key={table.id} table={table} onLeave={onLeave} /> : <FromRoom key={table.id} table={table} onLeave={onLeave} />}
      <Wardrobe />
    </>
  )
}

function TournamentFromRoom({ table: { sight }, onLeave }: { table: OnTable; onLeave: () => void }) {
  const source: TournamentSource = {
    view: sight.view as unknown as TournamentView,
    act: sendMove,
    left: sight.left,
    watch: (round) => void say({ type: 'watch', round }),
    next: goOnFromResult,
    waits: false,
    newGame: null,
    leave: onLeave,
    others: ({ isBusy }) => <Shown sight={sight} isBusy={isBusy} />,
  }
  return <Tournament source={source} />
}

function FromRoom({ table: { sight, news }, onLeave }: { table: OnTable; onLeave: () => void }) {
  const view = sight.view as unknown as WarotView
  // Every round deals a fresh hand, and a fresh hand has no order yet.
  const [{ round, order }, setKept] = useState<{ round: number; order: string[] }>({ round: view.round, order: [] })
  const source: WarotSource = {
    view,
    order: round === view.round ? order : [],
    ...(view.watching && { wayOut: 'Leave' as const }),
    act: sendMove,
    left: sight.left,
    arrange: (next) => setKept({ round: view.round, order: next }),
    waits: false,
    next: goOnFromResult,
    // Whoever only watches does not stand head to head with anyone.
    ready: view.watching ? null : news.ready,
    goOn: () => void sayReady(),
    newGame: null,
    leave: onLeave,
  }
  return <Playing source={source} others={({ isBusy }) => <Shown sight={sight} isBusy={isBusy} />} />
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
