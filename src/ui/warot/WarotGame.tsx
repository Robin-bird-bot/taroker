import { memo, useEffect, useMemo, useState } from 'react'
import { TAROTS } from '../../data'
import { everyPlayingCard } from '../../engine/cards'
import { warot } from '../../games/warot/rules'
import type { WarotState } from '../../games/warot/state'
import type { WarotView } from '../../games/warot/view'
import { asset } from '../assets'
import { useDeckImages } from '../cards/looks'
import { fetchPictures } from '../feel/shapes'
import { goOnFromResult, sayReady, sendMove, type OnTable } from '../online'
import { goBack } from '../router'
import { sitAlone } from '../table/people'
import { placingTime, thinkingTime } from '../table/think'
import { tarotInfo } from './info'
import { fetchArt } from './pieces/art'
import { TarotCard } from './pieces/TarotCard'
import { Playing, type Rest } from './Playing'
import { Shown } from './Shown'
import type { WarotSource } from './source'
import { isTournament } from './tournament/boardData'
import { Tournament } from './tournament/Tournament'
import { act, arrangeHand, botMove, goOn, newGame, RIVAL, useWarot, YOU } from './store'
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
      {isTournament(table.sight.view) ? <Tournament key={table.id} table={table} onLeave={onLeave} /> : <FromRoom key={table.id} table={table} onLeave={onLeave} />}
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
    ...(view.watching && { wayOut: 'Leave' as const }),
    act: sendMove,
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
