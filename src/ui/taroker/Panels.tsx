import { useEffect, useRef, type ReactNode } from 'react'
import { HANDS } from '../../games/taroker/hands'
import { WINS_NEEDED, type PublicPlayer, type TarokerView } from '../../games/taroker/rules'
import { Lettering } from '../Lettering'
import { PlayedCards, sum } from './PlayedHand'
import { YOU } from './store'

/** The part of the table that covers everything else: a heading, buttons, and whatever is inside. */
function Panel(props: { parts: string[]; label: string; buttons: ReactNode; children: ReactNode; onClose?: () => void }) {
  const { parts, label, buttons, children, onClose } = props
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [])
  return (
    <div ref={box} className="t-panel" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onKeyDown={(event) => event.key === 'Escape' && onClose?.()}>
      <header>
        <Lettering as="h2" parts={parts} label={label} />
        {buttons}
      </header>
      {children}
    </div>
  )
}

export function Wins({ count }: { count: number }) {
  return (
    <span className="wins" role="img" aria-label={`${count} rounds won`}>
      {Array.from({ length: WINS_NEEDED }, (_, i) => (
        <i key={i} className={i < count ? 'on' : ''} />
      ))}
    </span>
  )
}

const letteringFor = (player: PublicPlayer) => `names/${player.name.toLowerCase()}`

/** The hands one player has shown this round, with every card's points. */
export function PlayerPanel({ player, onClose }: { player: PublicPlayer; onClose: () => void }) {
  return (
    <Panel
      onClose={onClose}
      parts={[letteringFor(player)]}
      label={player.name}
      buttons={
        <>
          <span className="t-total">
            This round <b>{player.score}</b>
          </span>
          <button className="t-btn go" onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <ul className="t-hands">
        {player.played.map((hand, i) => (
          <li key={i}>
            <PlayedCards hand={hand} points />
            <div>
              <h3>{hand.name}</h3>
              <span className="dim">
                {hand.bonus ? `Cards ${hand.cardTotal} + bonus ${hand.bonus}` : `Cards ${hand.cardTotal}, no bonus`}
              </span>
            </div>
            <b>{hand.total}</b>
          </li>
        ))}
        {player.played.length === 0 && <li className="dim">No hands played yet this round.</li>}
      </ul>
    </Panel>
  )
}

export function MenuPanel(props: { onClose: () => void; onNewGame: () => void; onLeave: () => void }) {
  return (
    <Panel
      onClose={props.onClose}
      parts={['ui/menu']}
      label="Menu"
      buttons={
        <button className="t-btn go" onClick={props.onClose}>
          Keep playing
        </button>
      }
    >
      <div className="t-menu">
        <div>
          <button className="t-btn" onClick={props.onNewGame}>
            New game
          </button>
          <button className="t-btn" onClick={props.onLeave}>
            Main menu
          </button>
          <p className="dim">New game ends this one. If you go to the main menu, this one waits here until you close the page.</p>
        </div>
        <table>
          <thead>
            <tr>
              <th>Hand</th>
              <th>Cards</th>
              <th>Bonus</th>
            </tr>
          </thead>
          <tbody>
            {HANDS.map((hand) => (
              <tr key={hand.id}>
                <th scope="row">{hand.name}</th>
                <td>{hand.cards}</td>
                <td>{hand.bonus ? `+${hand.bonus}` : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

/** "Rook wins the round", in lettering pieces and as plain text. */
function headline(view: TarokerView): { parts: string[]; label: string } {
  const over = view.champion !== null
  const winners = over ? [view.champion!] : view.winners
  const names = winners.map((seat) => view.players[seat])
  if (winners.length > 2) {
    return winners.length === 3
      ? { parts: ['ui/three-way-tie'], label: 'Three way tie' }
      : { parts: ['ui/four-way-tie'], label: 'Four way tie' }
  }
  if (winners.length === 2) {
    const [a, b] = names
    return { parts: [letteringFor(a), 'ui/and', letteringFor(b), 'ui/tie'], label: `${a.name} and ${b.name} tie` }
  }
  const verb = winners[0] === YOU ? 'win' : 'wins'
  const what = over ? 'the game' : 'the round'
  return {
    parts: [letteringFor(names[0]), `ui/${verb}`, over ? 'ui/the-game' : 'ui/the-round'],
    label: `${names[0].name} ${verb} ${what}`,
  }
}

interface EndProps {
  view: TarokerView
  onNext: () => void
  onAgain: () => void
  onLeave: () => void
}

/** Everyone's hands side by side when a round or the game ends. */
export function RoundEnd({ view, onNext, onAgain, onLeave }: EndProps) {
  const over = view.phase === 'gameOver'
  const note = view.tiebreakNext
    ? 'More than one player has 3 wins. Each plays one more hand.'
    : view.winners.length > 1 && view.tiebreak === 0
      ? 'Every tied player wins the round.'
      : view.tiebreak > 0
        ? 'Decided by a tiebreak.'
        : ''
  return (
    <Panel
      {...headline(view)}
      buttons={
        over ? (
          <>
            <button className="t-btn go" onClick={onAgain}>
              Play again
            </button>
            <button className="t-btn" onClick={onLeave}>
              Main menu
            </button>
          </>
        ) : (
          <button className="t-btn go" onClick={onNext}>
            {view.tiebreakNext ? 'Tiebreak' : 'Next round'}
          </button>
        )
      }
    >
      {note && <p className="t-note">{note}</p>}
      <ul className="t-results">
        {view.inRound.map((seat) => {
          const player = view.players[seat]
          return (
            <li key={seat} className={view.winners.includes(seat) ? 'won' : ''}>
              <div className="who">
                <h3>{player.name}</h3>
                <Wins count={player.wins} />
              </div>
              {player.played.map((hand, i) => (
                <div key={i} className="result">
                  <PlayedCards hand={hand} small />
                  <span>
                    {hand.name}
                    <b>
                      {hand.bonus ? <span className="dim">{sum(hand)} = </span> : null}
                      {hand.total}
                    </b>
                  </span>
                </div>
              ))}
              <b className="total">{player.score}</b>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
