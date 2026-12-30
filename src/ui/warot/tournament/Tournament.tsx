import { useEffect, useMemo, useRef, useState } from 'react'
import type { TournamentView } from '../../../games/warot/tournament'
import type { WarotView } from '../../../games/warot/view'
import { useMusic } from '../../feel/music'
import { lasting, level } from '../../feel/run'
import { goOnFromResult, sendMove, type OnTable } from '../../online'
import { PerkScreen } from '../between/PerkScreen'
import { offerInfo } from '../info'
import { Playing } from '../Playing'
import { Shown } from '../Shown'
import type { WarotSource } from '../source'
import { Board } from './Board'
import type { LastSeen } from './boardData'
import { Space } from './Space'

/** How long the board stays behind the halves of the head to head while they slide in. */
const SLIDING = 520
const NOBODY = { tarots: [], spare: [] }

/** Whether what a room sends is a tournament, and not a game for two. */
export const isTournament = (view: object) => 'stage' in view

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
  const isPlaying = duel !== null && (stage === 'round' || (stage === 'meeting' && met === round) || (stage === 'over' && !hasSeenEnd))

  const goOn = () => {
    if (stage === 'over') return goOnFromResult()
    setMet(round)
    setSliding(level() > 0)
  }
  return (
    <>
      {isPlaying && <Round key={round} view={duel} ready={ready} sight={sight} onEnd={() => (stage === 'over' ? setSeenEnd(true) : sendMove({ type: 'nextRound' }))} onLeave={onLeave} />}
      {(!isPlaying || isSliding) && (
        <Space isLeft={isPlaying} onLeave={onLeave}>
          {(screen, onMenu, isCovered) =>
            options ? (
              <>
                <PerkScreen
                  title="Choose a Tarot"
                  player={NOBODY}
                  screen={screen}
                  arranging={{ type: 'arrange', title: 'Choose a Tarot', options: options.map(offerInfo), attaching: null, mustDelete: false, news: null }}
                  onArrange={sendMove}
                  onMenu={onMenu}
                />
                <Shown sight={sight} isBusy={false} />
              </>
            ) : (
              <Board view={view} sight={sight} screen={screen} last={last} isCovered={isCovered} isLeft={isPlaying} onGoOn={goOn} onMenu={onMenu} />
            )
          }
        </Space>
      )}
    </>
  )
}

/** One round against one of the others, on the table for two. */
function Round({ view, ready, sight, onEnd, onLeave }: { view: WarotView; ready: boolean[] | null; sight: OnTable['sight']; onEnd: () => void; onLeave: () => void }) {
  const [order, setOrder] = useState<string[]>([])
  const source: WarotSource = {
    view,
    order,
    act: sendMove,
    arrange: setOrder,
    waits: false,
    next: onEnd,
    isTournament: true,
    ready,
    goOn: () => void sendMove({ type: 'meet' }),
    newGame: null,
    leave: onLeave,
  }
  return <Playing source={source} others={({ isBusy }) => <Shown sight={sight} isBusy={isBusy} />} />
}
