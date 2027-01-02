import { useEffect, useEffectEvent, useMemo, useState, type ReactNode } from 'react'
import { EmberSpace } from '../door/Backdrop'
import { useMusic } from '../feel/music'
import { stopShows } from '../feel/run'
import { personAt, useAtTable, withNames } from '../table/people'
import { useTelling } from '../report/atTable'
import { useIsReporting } from '../report/store'
import { Reactions } from '../table/Reactions'
import { useScreen, type Screen } from '../table/screen'
import { useShow } from '../table/useShow'
import { Auction } from './auction/Auction'
import { hasAuction, isAtAuction, type AuctionScene } from './auction/auctionData'
import { CardsScreen } from './between/CardsScreen'
import { PerkScreen } from './between/PerkScreen'
import { Duel } from './Duel'
// The table layout. To swap it, change this one line to another component from ./layouts.
import { WarotTable as Table } from './layouts/WarotTable'
import { movesTold } from './logData'
import { meetingOf } from './meeting'
import { TablePanel } from './Panels'
import type { Other } from './pieces/Doing'
import { playWarot } from './shows'
import type { WarotSource } from './source'
import type { PanelName, Side, TableActions, TableData, WarotScene } from './tableData'
import { useTable } from './useTable'

/** Long enough to read two cards, if their show was cut short. */
const READ_PAUSE = 2200
/** Another move was still on its way. */
const AGAIN = 200

/** What is going on at the table, for whoever moves the other player. */
export interface Rest {
  /** Something is being shown. */
  isBusy: boolean
  /** Something is open over the table. */
  isCovered: boolean
}

/** The table with everything over it. It does not know where its game comes from: this device, a room, or a round of a tournament. */
export function Playing({ source, others }: { source: WarotSource; others: (rest: Rest) => ReactNode }) {
  const [box, screen] = useScreen()
  /** What is over the table: a panel, or all of a player's Tarots. */
  const [open, setOpen] = useState<{ panel: PanelName } | { tarots: Side } | null>(null)
  const people = useAtTable()
  useMusic('table-warot')
  const { view: given } = source
  const { wayOut, leave } = source
  const newest: WarotScene = useMemo(() => withNames(given), [given, people])
  /** Before the game, and after every round but the last. The table stays as it is behind it, even if the game has gone on. */
  const [meeting, setMeeting] = useState(() => (source.ready && (given.phase === 'between' || source.ready[given.you]) ? meetingOf(newest) : null))
  /** An auction lies over the table, which stays as it was. It is there until its cloth is gone, even if the game has gone on by then. */
  const [auction, setAuction] = useState<{ table: WarotScene; scene: AuctionScene } | null>(null)
  /** After which round the last one was. */
  const [cleared, setCleared] = useState(() => (hasAuction(given) && !isAtAuction(given) ? given.round : null))
  const latest = meeting?.view ?? auction?.table ?? newest
  const { view, busy } = useShow(latest, playWarot)
  const isSame = hasAuction(newest) && newest.round === (auction ?? { table: view }).table.round
  if (auction) {
    if (isSame && newest !== auction.scene) setAuction({ ...auction, scene: newest })
  } else if (isSame && !busy && !meeting && hasAuction(view) && cleared !== view.round) setAuction({ table: view, scene: newest })

  // The show already gave time to read both cards. If it was cut short they stay up for a moment.
  const isReading = latest.pending?.type === 'look' && latest.pending.why === 'fight' && latest.pending.seats.includes(latest.you) && !latest.watching
  const wasShown = view.pending === null
  const hasRead = useEffectEvent(() => source.act({ type: 'seen', seat: latest.you }))
  const isReporting = useIsReporting()
  const isStopped = (open !== null || isReporting) && source.waits
  useTelling((moves) => movesTold(view, moves))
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
    leave,
    // Whatever is still being destroyed is cut short. The rules have already put it where it goes.
    next: () => {
      stopShows()
      if (latest.phase === 'roundEnd' && !source.isTournament && !latest.watching) setMeeting(meetingOf(latest))
      else source.next()
    },
  })

  const goBack = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.repeat || wayOut !== 'Back' || open) return
    event.preventDefault()
    leave()
  })
  useEffect(() => {
    const press = (event: KeyboardEvent) => goBack(event)
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])

  return (
    <main className="warot-table">
      <h1 className="sr-only">Warot</h1>
      <EmberSpace />
      <div ref={box} className="table-room">
        {screen && <Table data={meeting ? { ...data, ending: null } : data} actions={actions} covered={open !== null || meeting !== null || auction !== null || data.step !== null} screen={screen} wayOut={wayOut} clock={{ left: source.left ?? null, runs: !isStopped && !meeting }} />}
      </div>
      {screen && !meeting && !auction && <Between data={data} screen={screen} round={view.round} you={view.you} act={source.act} others={source.others ?? theOther(data.players.them)} onMenu={() => setOpen({ panel: 'menu' })} />}
      {screen && auction && (
        <Auction
          key={auction.table.round}
          scene={auction.scene}
          people={auction.scene.players.map((_, seat) => personAt(seat))}
          screen={screen}
          isOver={!isSame}
          hasTable
          act={source.act}
          isCovered={open !== null}
          onMenu={() => (wayOut ? leave() : setOpen({ panel: 'menu' }))}
          onDone={() => {
            setCleared(auction.table.round)
            setAuction(null)
          }}
          others={(isBusy) => others({ isBusy, isCovered: open !== null })}
        />
      )}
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
          canTest={source.newGame !== null && !source.isTournament}
          onLeave={() => {
            close()
            source.leave()
          }}
        />
      )}
      {screen && <Reactions screen={screen} isBusy={busy || meeting !== null || auction !== null || open !== null} spot={(at) => box.current?.querySelector(`.rival.${at === latest.you ? 'you' : 'them'} .portrait`) ?? null} isBeside />}
      {!auction && others({ isBusy: busy || meeting !== null, isCovered: open !== null || meeting !== null })}
    </main>
  )
}

const theOther = ({ person, name, isChoosing }: TableData['players']['them']): Other[] => [{ person, name, what: isChoosing ? 'choosing' : 'ready' }]

/** What you do before a round begins, on a screen over the table. */
function Between({ data, screen, round, you, act, others, onMenu }: { data: TableData; screen: Screen; round: number; you: number; act: WarotSource['act']; others: Other[]; onMenu: () => void }) {
  const { step, players } = data
  const shared = { screen, onMenu, others }
  if (step?.type === 'cards') {
    const take = (card: string | null) => {
      if (step.id === 'judge') act({ type: 'judge', seat: you, card })
      else if (card) act({ type: 'takeBack', seat: you, card })
    }
    return <CardsScreen key={step.id} step={step} onTake={take} {...shared} />
  }
  if (step?.type === 'arrange') {
    return <PerkScreen key={round} title={step.title} player={players.you} arranging={step} onArrange={(action) => act({ ...action, seat: you })} {...shared} />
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
  return <PerkScreen title={side === 'you' && !data.isWatching ? 'Your Tarots' : player.name} player={player} screen={screen} uses={side === 'you' ? data.uses : []} onUse={use} onClose={onClose} />
}
