import { Panel } from './Panel'
import type { Screen } from './screen'

/** Before leaving a game with others. */
export function LeaveQuestion({ screen, isOut, onStay, onLeave }: { screen: Screen; /** Of a tournament. */ isOut: boolean; onStay: () => void; onLeave: () => void }) {
  return (
    <Panel label="Leave the game?" screen={screen} onClose={onStay} className="leave-panel">
      <h2>Leave the game?</h2>
      <p>{isOut ? 'You are out, so the others play on without you. You cannot come back into this game.' : 'The computer plays on for you, and you cannot come back into this game.'}</p>
      <div>
        <button className="tb go named" onClick={onStay}>
          Keep playing
        </button>
        <button className="tb named" onClick={onLeave}>
          Leave
        </button>
      </div>
    </Panel>
  )
}
