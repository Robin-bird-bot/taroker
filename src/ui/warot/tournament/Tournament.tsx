import { useEffect, useMemo, useRef, useState } from 'react'
import { nameOf } from '../../../engine/people'
import { WATCHER } from '../../../engine/turns'
import type { TournamentView } from '../../../games/warot/tournament'
import type { WarotView } from '../../../games/warot/view'
import { useMusic } from '../../feel/music'
import { lasting, level } from '../../feel/run'
import { goOnFromResult, say, sendMove, type OnTable } from '../../online'
import { useEveryone } from '../../table/people'
import { PerkScreen } from '../between/PerkScreen'
import { offerInfo } from '../info'
import type { Other } from '../pieces/Doing'
import { Playing } from '../Playing'
import { Shown } from '../Shown'
import type { WarotSource } from '../source'
import type { WarotScene } from '../tableData'
import { Board } from './Board'
import { boardOf, type LastSeen } from './boardData'
import { Space } from './Space'

/** How long the board stays behind the halves of the head to head while they slide in. */
const SLIDING = 520
const NOBODY = { tarots: [], spare: [] }

const watch = (round: number | null) => void say({ type: 'watch', round })

/**
 * A tournament for three or four players: your first Tarot, and then the board and an ordinary round for two by turns.
 * What comes next is always what the room says. Only the clicks on from the board are this device's own.
 */
export function Tournament({ table: { sight }, onLeave }: { table: OnTable; onLeave: () => void }) {
  const view = sight.view as unknown as TournamentView
  const { stage, round, ready, options } = view
  useMusic('table-warot')
  // Most of what happens is in the other round. Your own table must not notice that.
  const text = JSON.stringify(view.duel && { ...view.duel, log: view.log })
  const duel = useMemo(() => JSON.parse(text) as WarotView | null, [text])
  /** What the board showed when it was last there. */
  const last = useRef<LastSeen | null>(null)
  /** The round you have gone on to from the board. */
  const [met, setMet] = useState(() => (duel && ready?.[duel.you] ? round : 0))
  const [isSliding, setSliding] = useState(false)
  /** The last round has been looked at, and the board says who won. */
  const [hasSeenEnd, setSeenEnd] = useState(false)
  useEffect(() => {
    if (!isSliding) return
    const timer = window.setTimeout(() => setSliding(false), lasting(SLIDING))
    return () => window.clearTimeout(timer)
  }, [isSliding])
  const people = useEveryone()
  const { rows } = boardOf(view)
  const others = view.rows.flatMap(({ doing }, seat): Other[] => (seat === view.you || rows[seat].isOut || !people[seat] ? [] : [{ person: people[seat], name: nameOf(people[seat]), what: doing }]))
  /** The round of two others that you look into while you wait. */
  const watched = duel?.watching ? duel : null
  const records = useMemo(() => view.seats?.map((seat) => view.rows[seat] ?? null), [view.seats, view.rows])
  const isPlaying = duel !== null && !watched && (stage === 'round' || (stage === 'meeting' && met === round) || (stage === 'over' && !hasSeenEnd))

  const goOn = () => {
    if (stage === 'over') return goOnFromResult()
    setMet(round)
    setSliding(level() > 0)
  }
  if (watched) return <Watched key={`${round} ${view.seats}`} view={{ ...watched, records }} sight={sight} />
  return (
    <>
      {isPlaying && <Round key={round} view={duel} ready={ready} sight={sight} others={others} onEnd={() => (stage === 'over' ? setSeenEnd(true) : sendMove({ type: 'nextRound' }))} onLeave={onLeave} />}
      {(!isPlaying || isSliding) && (
        <Space isLeft={isPlaying} onLeave={onLeave}>
          {(screen, onMenu, isCovered) =>
            options ? (
              <>
                <PerkScreen
                  title="Choose a Tarot"
                  player={NOBODY}
                  screen={screen}
                  arranging={{ type: 'arrange', title: 'Choose a Tarot', options: options.map(offerInfo), attaching: null, mustDelete: false, left: null, news: null }}
                  onArrange={sendMove}
                  onMenu={onMenu}
                  others={others}
                />
                <Shown sight={sight} isBusy={false} />
              </>
            ) : (
              <Board view={view} sight={sight} screen={screen} last={last} isCovered={isCovered} isLeft={isPlaying} onGoOn={goOn} onWatch={watch} onMenu={view.you === WATCHER ? onLeave : onMenu} />
            )
          }
        </Space>
      )}
    </>
  )
}

/** A round between two others, on the same table, but with nobody's hand. The board comes back by itself when it is over. */
function Watched({ view, sight }: { view: WarotScene; sight: OnTable['sight'] }) {
  const back = () => watch(null)
  const source: WarotSource = { view, order: [], act: () => false, arrange: () => {}, waits: false, next: back, isTournament: true, ready: null, goOn: () => {}, newGame: null, wayOut: 'Back', leave: back }
  return <Playing source={source} others={({ isBusy }) => <Shown sight={sight} isBusy={isBusy} />} />
}

/** One round against one of the others, on the table for two. */
function Round({ view, ready, sight, others, onEnd, onLeave }: { view: WarotView; ready: boolean[] | null; sight: OnTable['sight']; others: Other[]; onEnd: () => void; onLeave: () => void }) {
  const [order, setOrder] = useState<string[]>([])
  const source: WarotSource = {
    view,
    order,
    act: sendMove,
    arrange: setOrder,
    waits: false,
    next: onEnd,
    isTournament: true,
    others,
    ready,
    goOn: () => void sendMove({ type: 'meet' }),
    newGame: null,
    leave: onLeave,
  }
  return <Playing source={source} others={({ isBusy }) => <Shown sight={sight} isBusy={isBusy} />} />
}
