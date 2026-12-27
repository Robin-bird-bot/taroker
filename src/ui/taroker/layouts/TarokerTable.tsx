import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Card } from '../../cards/Card'
import { Lettering } from '../../Lettering'
import { LOW } from '../../table/fanLayout'
import { Fan } from '../../table/Fan'
import { Portrait } from '../../table/Portrait'
import { Rail } from '../../table/Rail'
import { screenStyle } from '../../table/screen'
import { Pips, Wins } from '../pieces'
import type { TableHand, TablePlayer, TableProps } from '../tableData'
import { AREA, columnsFor, type Columns } from './columns'
import './taroker-table.css'

const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`

/** Players along the top, their hands in columns on the table, your fan and buttons below. See docs/TABLES.md. */
export function TarokerTable({ data, actions, covered, screen }: TableProps) {
  const [fan, setFan] = useState(LOW)
  const { players, choices, prompt, end } = data
  const columns = columnsFor(screen, players.length, Math.max(...players.map(({ hands }) => hands.length)))
  // Who won goes between the table and the fan. Upright there is no room there, so it goes above the buttons.
  const upright = screen.shape === 'upright'
  const heading = data.heading && <Lettering as="h2" className="winner" {...data.heading} />
  const place = { left: u(columns.left), width: u(columns.width * players.length) }

  const table = useRef<HTMLDivElement>(null)
  // On a phone the table scrolls. Bring the hand that was just played into view.
  useEffect(() => {
    const box = table.current!
    const hand = box.querySelector<HTMLElement>(`[data-hand="${data.newest}"]`)
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!hand) box.scrollTo({ top: 0 })
    else box.scrollTo({ top: hand.offsetTop + hand.offsetHeight - box.clientHeight, behavior: calm ? 'auto' : 'smooth' })
  }, [data.newest, screen.shape])

  return (
    <div className={`tt ${screen.shape}`} style={screenStyle(screen)} inert={covered}>
      <Rail game="taroker" />
      <ul className="seats" style={place}>
        {players.map((player) => (
          <Seat key={player.seat} player={player} />
        ))}
      </ul>
      <div ref={table} className="columns" style={{ ...place, top: u(AREA[screen.shape].top), bottom: u(AREA[screen.shape].bottom) }}>
        {players.map((player) => (
          <ul key={player.seat} aria-label={`Hands played: ${player.name}`} style={{ '--c': player.color } as CSSProperties}>
            {player.hands.map((hand) => (
              <li key={hand.id} data-hand={hand.id}>
                <PlayedHand
                  hand={hand}
                  columns={columns}
                  onOpen={() => {
                    setFan(LOW)
                    actions.openHand(hand.id)
                  }}
                />
              </li>
            ))}
          </ul>
        ))}
      </div>

      {data.message && <p className="message">{data.message}</p>}
      {!upright && heading}
      <p className="sr-only" aria-live="polite">
        {data.spoken}
      </p>

      <button className="tb menu-button" onClick={actions.openMenu}>
        Menu
      </button>
      <Fan
        game="taroker"
        screen={screen}
        cards={data.hand}
        state={fan}
        onState={setFan}
        onPick={actions.pick}
        covered={covered}
        specialName="Tarots"
        sort={screen.shape === 'sideways' ? actions.sort : undefined}
      />

      <div className="controls">
        <div className={`box choices ${choices.length > 1 ? 'many' : ''}`}>
          {choices.length > 1 ? (
            choices.map(({ id, name, isChosen }) => (
              <button key={id} aria-pressed={isChosen} onClick={() => actions.choose(id)}>
                {name}
              </button>
            ))
          ) : choices.length === 1 ? (
            <span>{choices[0].name}</span>
          ) : (
            (upright && heading) || (!(end && prompt.note) && <span className={end ? '' : 'dim'}>{prompt.text}</span>)
          )}
          {prompt.note && <small>{prompt.note}</small>}
        </div>
        {end ? (
          <>
            <button
              className={`tb go ${end.isGameOver ? '' : 'wide'}`}
              onClick={() => {
                setFan(LOW)
                actions.next()
              }}
            >
              {end.next}
            </button>
            {end.isGameOver && (
              <button className="tb rest" onClick={actions.leave}>
                Main menu
              </button>
            )}
          </>
        ) : (
          <>
            <button
              className="tb go"
              disabled={!data.canPlay}
              onClick={() => {
                setFan(LOW)
                actions.play()
              }}
            >
              Play
              <Pips {...data.handsLeft} shape="cards" label="hands" />
            </button>
            <button className="tb" disabled={!data.canDiscard} onClick={actions.discard}>
              Discard
              <Pips {...data.discardsLeft} shape="crosses" label="discards" />
            </button>
            {screen.shape !== 'sideways' && (
              <button className="tb" onClick={actions.sort}>
                Sort
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/* Later phases: an opponent's active relics and items go in the free space to the right of `who`.
   Yours go at the bottom left of the table, next to the Constellation. */
function Seat({ player }: { player: TablePlayer }) {
  const { name, color, score, wins, isMarked, isOut } = player
  return (
    <li className={`seat ${isMarked ? 'marked' : ''} ${isOut ? 'out' : ''}`} style={{ '--c': color } as CSSProperties}>
      <Portrait />
      <div className="who">
        <h2>{name}</h2>
        <b>{score}</b>
        <Wins count={wins} />
      </div>
    </li>
  )
}

function PlayedHand({ hand, columns, onOpen }: { hand: TableHand; columns: Columns; onOpen: () => void }) {
  const step = columns.step(hand.cards.length + hand.extras.length)
  const size = { '--card-w': u(columns.card), '--step': u(step - columns.card) } as CSSProperties
  return (
    <button className="hand" onClick={onOpen}>
      <span className="hand-cards" style={size}>
        {hand.cards.map(({ item }) => (
          <Card key={item.id} item={item} game="taroker" decorative />
        ))}
        {hand.extras.map(({ item }) => (
          <span key={item.id} className="extra">
            <Card item={item} game="taroker" showText={false} decorative />
          </span>
        ))}
      </span>
      <span className="hand-name">
        <span>{hand.name}</span> <b>{hand.score}</b>
      </span>
    </button>
  )
}
