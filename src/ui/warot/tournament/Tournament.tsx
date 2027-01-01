import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { nameOf } from '../../../engine/people'
import { WATCHER } from '../../../engine/turns'
import type { TournamentView } from '../../../games/warot/tournament'
import type { WarotView } from '../../../games/warot/view'
import { readyMusic, useMusic } from '../../feel/music'
import { lasting, level } from '../../feel/run'
import { useEveryone } from '../../table/people'
import { Auction } from '../auction/Auction'
import { isAtAuction, type AuctionScene } from '../auction/auctionData'
import { PerkScreen } from '../between/PerkScreen'
import { offerInfo, perkInfo, tarotInfo } from '../info'
import type { Other } from '../pieces/Doing'
import { Playing, type Rest } from '../Playing'
import type { WarotSource } from '../source'
import { stepInfo, type WarotScene } from '../tableData'
import { Board } from './Board'
import { boardOf, type LastSeen } from './boardData'
import { Space } from './Space'
import { Victory } from './victory/Victory'

/** How long the board stays behind the halves of the head to head while they slide in. */
const SLIDING = 520
const NOBODY = { tarots: [], spare: [] }

/** Where a tournament comes from: this device, or a room. Like `WarotSource`, for everything around the rounds as well. */
export interface TournamentSource {
  view: TournamentView
  /** Sends a move of yours. False if it is not allowed, or cannot be done right now. */
  act: (action: { type: string }) => boolean
  /** Looks into a round of two others, by its `roundId`, or away again. */
  watch: (round: number | null) => void
  /** On from the board when it is over. */
  next: () => void
  /** Whether the others wait while something covers the table. */
  waits: boolean
  /** How you keep your hand, where that is remembered. Otherwise it is only for as long as the round is on the screen. */
  hand?: { order: string[]; arrange: (order: string[]) => void }
  /** What is left of your time to put down your cards, in milliseconds, when it was running before the table was there. */
  left?: number | null
  /** Null where only the whole room can begin another one. */
  newGame: (() => void) | null
  leave: () => void
  /** Is told what is going on here. */
  others: (rest: Rest) => ReactNode
}

/**
 * A tournament for three to eight players: your first Tarot, and then the board and an ordinary round for two by turns.
 * What comes next is always what the source says. Only the clicks on from the board are this screen's own.
 */
export function Tournament({ source }: { source: TournamentSource }) {
  const { view, act, watch } = source
  const { stage, round, ready, options } = view
  useMusic('table-warot')
  // Most of what happens is in the other round. Your own table must not notice that.
  const text = JSON.stringify(view.duel && { ...view.duel, log: view.log })
  const duel = useMemo(() => JSON.parse(text) as WarotView | null, [text])
  const hallText = JSON.stringify(view.hall && { seats: view.hall.seats, game: { ...view.hall.game, log: view.log } })
  const hall = useMemo(() => JSON.parse(hallText) as { seats: number[]; game: AuctionScene } | null, [hallText])
  /** The auction stays until its cloth is gone, even if everything there is done by then. */
  const [auction, setAuction] = useState<{ hall: typeof hall & {}; others: number[] } | null>(null)
  const [cleared, setCleared] = useState(() => (hall && !isAtAuction(hall.game) ? round : null))
  if (hall && auction?.hall !== hall && cleared !== round) setAuction({ hall, others: view.halls.find((seats) => !seats.includes(view.you)) ?? [] })
  /** What the board showed when it was last there. */
  const last = useRef<LastSeen | null>(null)
  /** The round you have gone on to from the board. */
  const [met, setMet] = useState(() => (duel && ready?.[duel.you] ? round : 0))
  const [isSliding, setSliding] = useState(false)
  /** The last round has been looked at, and the board says who won. */
  const [hasSeenEnd, setSeenEnd] = useState(false)
  /** Whoever only watches sees how it ended on the board after that, until the room goes on. */
  const [hasSeenVictory, setSeenVictory] = useState(false)
  const isOver = stage === 'over'
  useEffect(() => {
    if (isOver) readyMusic('victory')
    else setSeenVictory(false)
  }, [isOver])
  useEffect(() => {
    if (!isSliding) return
    const timer = window.setTimeout(() => setSliding(false), lasting(SLIDING))
    return () => window.clearTimeout(timer)
  }, [isSliding])
  const people = useEveryone()
  const board = boardOf(view)
  const { rows } = board
  const others = view.rows.flatMap(({ doing }, seat): Other[] => (seat === view.you || rows[seat].isOut || !people[seat] ? [] : [{ person: people[seat], name: nameOf(people[seat]), what: doing }]))
  /** The round of two others that you look into while you wait. */
  const watched = duel?.watching ? duel : null
  const records = useMemo(() => view.seats?.map((seat) => view.rows[seat] ?? null), [view.seats, view.rows])
  const isPlaying = duel !== null && !watched && (stage === 'round' || (stage === 'meeting' && met === round) || (stage === 'over' && !hasSeenEnd)) && !auction

  /** After the auction, perks go on Tarots. */
  const step = hall?.game.step && stepInfo(hall.game, hall.game.step)
  const arranging = step?.type === 'arrange' ? step : null
  const own = hall?.game.players[hall.game.you]
  const mine = { tarots: own?.tarots.map(tarotInfo) ?? [], spare: own?.spare.map(perkInfo) ?? [] }

  const goOn = () => {
    if (stage === 'over') return source.next()
    setMet(round)
    setSliding(level() > 0)
  }
  if (watched) return <Watched key={`${round} ${view.seats}`} view={{ ...watched, records }} source={source} />
  return (
    <>
      {isPlaying && <Round key={round} view={duel} ready={ready} source={source} others={others} onEnd={() => (stage === 'over' ? setSeenEnd(true) : act({ type: 'nextRound' }))} />}
      {(!isPlaying || isSliding) && (
        <Space isLeft={isPlaying} onNewGame={source.newGame ?? undefined} onLeave={source.leave}>
          {(screen, onMenu, isCovered) =>
            auction ? (
              <Auction
                key={auction.hall.game.round}
                scene={auction.hall.game}
                people={auction.hall.seats.map((seat) => people[seat])}
                elsewhere={auction.others.map((seat) => people[seat])}
                screen={screen}
                isOver={!hall}
                hasTable={false}
                act={act}
                isCovered={isCovered}
                onMenu={onMenu}
                onDone={() => {
                  setCleared(auction.hall.game.round)
                  setAuction(null)
                }}
                others={(isBusy) => source.others({ isBusy, isCovered })}
              />
            ) : arranging ? (
              <>
                <PerkScreen title={arranging.title} player={mine} arranging={arranging} onArrange={act} screen={screen} onMenu={onMenu} others={others} />
                {source.others({ isBusy: false, isCovered })}
              </>
            ) : options ? (
              <>
                <PerkScreen
                  title="Choose a Tarot"
                  player={NOBODY}
                  screen={screen}
                  arranging={{ type: 'arrange', title: 'Choose a Tarot', options: options.map(offerInfo), attaching: null, mustDelete: false, hasRoom: true, left: null, news: null }}
                  onArrange={act}
                  onMenu={onMenu}
                  others={others}
                />
                {source.others({ isBusy: false, isCovered })}
              </>
            ) : isOver && board.champion !== null && people[board.champion] && !hasSeenVictory ? (
              <>
                <Victory
                  board={{ ...board, champion: board.champion }}
                  you={view.you}
                  people={people.map((person) => ({ away: null, ...person }))}
                  screen={screen}
                  goesOn={view.you === WATCHER}
                  onDone={() => (view.you === WATCHER ? setSeenVictory(true) : source.next())}
                />
                {source.others({ isBusy: false, isCovered })}
              </>
            ) : (
              <Board view={view} others={source.others} screen={screen} last={last} isCovered={isCovered} isLeft={isPlaying} onGoOn={goOn} onWatch={watch} onMenu={view.you === WATCHER ? source.leave : onMenu} />
            )
          }
        </Space>
      )}
    </>
  )
}

/** A round between two others, on the same table, but with nobody's hand. The board comes back by itself when it is over. */
function Watched({ view, source: { watch, waits, others } }: { view: WarotScene; source: TournamentSource }) {
  const back = () => watch(null)
  const source: WarotSource = { view, order: [], act: () => false, arrange: () => {}, waits, next: back, isTournament: true, ready: null, goOn: () => {}, newGame: null, wayOut: 'Back', leave: back }
  return <Playing source={source} others={others} />
}

/** One round against one of the others, on the table for two. */
function Round({ view, ready, source: from, others, onEnd }: { view: WarotView; ready: boolean[] | null; source: TournamentSource; others: Other[]; onEnd: () => void }) {
  const [order, arrange] = useState<string[]>([])
  const source: WarotSource = {
    view,
    ...(from.hand ?? { order, arrange }),
    act: from.act,
    left: from.left,
    waits: from.waits,
    next: onEnd,
    isTournament: true,
    others,
    ready,
    goOn: () => void from.act({ type: 'meet' }),
    newGame: from.newGame,
    leave: from.leave,
  }
  return <Playing source={source} others={from.others} />
}
