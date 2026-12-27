import { GAME_INFO } from '../../data'
import { MAX_PLAYERS } from '../../games/taroker/rules'
import { ScreenHeader } from '../ScreenHeader'
import { newGame, opponentNames } from './store'

/** Chosen before the game: how many bots to play against. */
export function Setup() {
  return (
    <main className="screen taroker-setup">
      <ScreenHeader lettering="taroker/_game" label={GAME_INFO.taroker.name} />
      <div className="setup">
        <h2>How many opponents?</h2>
        <div className="setup-choices">
          {Array.from({ length: MAX_PLAYERS - 1 }, (_, i) => i + 1).map((count) => (
            <button key={count} className="t-btn go" onClick={() => newGame(count)}>
              <span className="count">{count}</span>
              <span className="names">{opponentNames(count).join(', ')}</span>
            </button>
          ))}
        </div>
        <p>
          Each round you play 3 poker hands, and can discard twice. The highest total wins the round. The first to win 3
          rounds wins the game.
        </p>
      </div>
    </main>
  )
}
