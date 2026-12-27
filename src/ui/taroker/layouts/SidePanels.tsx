import { Card } from '../../cards/Card'
import { PlayedCards, Wins } from '../pieces'
import type { TableProps } from '../tableData'
import './side-panels.css'

/** Layout A in design/layouts-taroker.png: players on the left, cards in the middle, buttons on the right. */
export function SidePanels({ data, actions, covered }: TableProps) {
  const { last, selection } = data
  return (
    <div className="table side-panels" inert={covered}>
      <div className="t-left">
        {data.players.map((player) => (
          <button
            key={player.seat}
            className={`box player ${player.isTurn ? 'now' : ''} ${player.isOut ? 'out' : ''}`}
            onClick={() => actions.openPlayer(player.seat)}
          >
            <span className="name">{player.name}</span>
            <span className="score">{player.score}</span>
            <Wins count={player.wins} />
            <span className="dealer">{player.isDealer ? 'Dealer' : ''}</span>
            <span className="left-over">
              <span>
                Hands <b>{player.handsLeft}</b>
              </span>
              <span>
                Discards <b>{player.discardsLeft}</b>
              </span>
            </span>
          </button>
        ))}
      </div>

      <div className="t-mid">
        {last ? (
          <>
            <p className="t-last-line">
              {last.text}: {last.sum && `${last.sum} = `}
              <b>{last.hand.total}</b>
            </p>
            <PlayedCards key={last.id} hand={last.hand} />
          </>
        ) : (
          <p className="t-last-line">{data.opening}</p>
        )}
        <p className="t-news" aria-live="polite">
          {data.news}
        </p>
        <div className="hand" role="group" aria-label="Your hand">
          {data.hand.map((card) => (
            <button
              key={card.id}
              className={card.picked ? 'up' : ''}
              aria-pressed={card.picked}
              aria-label={card.name}
              onClick={() => actions.pick(card.id)}
            >
              <Card item={card.item} game="taroker" decorative />
            </button>
          ))}
        </div>
      </div>

      <div className="t-right">
        <div className="box selection">
          <span className="name">{selection.title}</span>
          {selection.detail && <span className="dim">{selection.detail}</span>}
          {selection.total !== null && <b className="big">{selection.total}</b>}
          {selection.jokers.map((note, i) => (
            <span key={i} className="joker-note">
              {note}
            </span>
          ))}
        </div>
        <button className="t-btn go" disabled={!data.canPlay} onClick={actions.play}>
          Play
        </button>
        <button className="t-btn" disabled={!data.canDiscard} onClick={actions.discard}>
          Discard
        </button>
        <div className="t-pair">
          <button className="t-btn" aria-label={`Sort by ${data.sortedBy === 'rank' ? 'suit' : 'rank'}`} onClick={actions.sort}>
            Sort
          </button>
          <button className="t-btn" onClick={actions.openMenu}>
            Menu
          </button>
        </div>
      </div>
    </div>
  )
}
