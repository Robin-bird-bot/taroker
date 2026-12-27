import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Card } from '../../cards/Card'
import { level } from '../../feel/run'
import { useStage } from '../../feel/stage'
import { useSettings } from '../../settings'
import { Ending } from '../../table/Ending'
import { BIGGEST, FAN, LOW } from '../../table/fanLayout'
import { Fan } from '../../table/Fan'
import { FanSize } from '../../table/FanSize'
import { Pile } from '../../table/Pile'
import { Portrait } from '../../table/Portrait'
import { screenStyle } from '../../table/screen'
import { TableTop } from '../../table/TableTop'
import { Pips, Wins } from '../pieces'
import type { PanelName, TableHand, TablePlayer, TableProps } from '../tableData'
import { AREA, columnsFor, type Columns } from './columns'
import './taroker-table.css'

const CARD_BACK = { kind: 'back', id: 'back', of: 'playing' } as const
const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`

/** Players along the top, their hands in columns on the table, your fan and buttons below. See docs/TABLES.md. */
export function TarokerTable({ data, actions, covered, screen }: TableProps) {
  const [fan, setFan] = useState(LOW)
  const { fanSize } = useSettings()
  const { players, choices, prompt } = data
  const { shape } = screen
  const columns = columnsFor(screen, players.length, Math.max(...players.map(({ hands }) => hands.length)))
  const open = (panel: PanelName) => {
    setFan(LOW)
    actions.openPanel(panel)
  }
  const place = { left: u(columns.left), width: u(columns.width * players.length) }

  const whole = useRef<HTMLDivElement>(null)
  useStage(whole, screen)
  // Upright, a big fan reaches past the buttons, so they make way for it.
  const lift = shape === 'upright' && fan.raised ? FAN[shape].raised * (Math.min(fanSize, BIGGEST[shape]) - 1) : 0

  const table = useRef<HTMLDivElement>(null)
  // On a phone the table scrolls. Bring the hand that was just played into view.
  useEffect(() => {
    const box = table.current!
    const hand = box.querySelector<HTMLElement>(`[data-hand="${data.newest}"]`)
    if (!hand) box.scrollTo({ top: 0 })
    else box.scrollTo({ top: hand.offsetTop + hand.offsetHeight - box.clientHeight, behavior: level() ? 'smooth' : 'auto' })
  }, [data.newest, screen.shape])

  return (
    <div ref={whole} className={`table tt ${shape}`} style={screenStyle(screen)} inert={covered}>
      <TableTop />
      <ul className="seats" style={place}>
        {players.map((player) => (
          <Seat key={player.seat} player={player} />
        ))}
      </ul>
      <div ref={table} className="columns" style={{ ...place, top: u(AREA[screen.shape].top), bottom: u(AREA[screen.shape].bottom) }}>
        {players.map((player) => (
          <ul key={player.seat} aria-label={`Hands played: ${player.name}`} style={{ '--c': player.color } as CSSProperties}>
            {player.hands.map((hand) => (
              <li key={hand.id} data-hand={hand.id} className={hand.isHidden ? 'unseen' : ''}>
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

      {/* The Constellation's name joins this line in phase 4, and a click on it opens the card. */}
      <p className="legend">{data.round}</p>
      {data.message && <p className="message">{data.message}</p>}
      <p className="sr-only" aria-live="polite">
        {data.spoken}
      </p>

      <button className="tb quiet help-button" aria-label="Poker hands" onClick={() => open('hands')}>
        ?
      </button>
      <button className="tb quiet log-button" onClick={() => open('log')}>
        Log
      </button>
      <button className="tb quiet menu-button" onClick={() => open('menu')}>
        Menu
      </button>
      <button className="pile draw-pile has-pile" data-pile="draw" aria-label={`Cards left to draw: ${data.drawCount}`} onClick={() => open('draw')}>
        <Pile game="taroker" count={data.drawCount} top={CARD_BACK} />
        <b>{data.drawCount}</b>
      </button>
      <button className="pile discard-pile has-pile" data-pile="discard" aria-label={`Your discard pile: ${data.discards.length}`} onClick={() => open('discards')}>
        <Pile game="taroker" count={data.discards.length} top={data.discards.at(-1)?.item ?? CARD_BACK} under={data.discards.at(-2)?.item} messy />
        <b>{data.discards.length}</b>
      </button>
      <Fan
        game="taroker"
        screen={screen}
        cards={data.hand}
        state={fan}
        onState={setFan}
        onPick={actions.pick}
        onArrange={actions.arrange}
        covered={covered}
        specialName="Tarots"
        scale={fanSize}
      />
      {shape === 'computer' && <FanSize shape={shape} style={{ left: u(119), top: u(screen.height - 2.4), width: u(21.4), height: u(1.8) }} />}

      <div className="controls" style={lift ? { translate: `0 ${u(-lift)}` } : undefined}>
        <div className={`box choices ${choices.length || prompt.text ? '' : 'unseen'}`}>
          {choices.length > 1 ? (
            choices.map(({ id, name, isChosen }) => (
              <button key={id} className={`tb named ${isChosen ? 'gold' : 'quiet'}`} aria-pressed={isChosen} onClick={() => actions.choose(id)}>
                {name}
              </button>
            ))
          ) : choices.length === 1 ? (
            <span>{choices[0].name}</span>
          ) : (
            <span className="dim">{prompt.text}</span>
          )}
          {prompt.note && <small>{prompt.note}</small>}
        </div>
        <button
          className="tb go named gems"
          disabled={!data.canPlay}
          onClick={() => {
            setFan(LOW)
            actions.play()
          }}
        >
          Play
          <Pips {...data.handsLeft} shape="cards" label="hands" />
        </button>
        <button
          className="tb blue named gems"
          disabled={!data.canDiscard}
          onClick={() => {
            setFan(LOW)
            actions.discard()
          }}
        >
          Discard
          <Pips {...data.discardsLeft} shape="crosses" label="discards" />
        </button>
      </div>
      {data.ending && (
        <Ending {...data.ending} screen={screen} y={(AREA[shape].top + screen.height - AREA[shape].bottom) / 2} covered={covered} onDone={actions.next} />
      )}
    </div>
  )
}

/* Later phases: an opponent's Rituals, relics and items go in the free space to the right of `who`, or on the
   portrait's lower edge on an upright phone. Yours, and the button for the Rituals you hold, go at the bottom left. */
function Seat({ player }: { player: TablePlayer }) {
  const { name, color, score, wins, isTurn, isWinner, isOut } = player
  return (
    <li data-seat={player.seat} className={`seat ${isTurn ? 'turn' : ''} ${isWinner ? 'winner-seat' : ''} ${isOut ? 'out' : ''}`} style={{ '--c': color } as CSSProperties}>
      <Portrait />
      <div className="who">
        <h2>{name}</h2>
        <b className="seat-score">{score}</b>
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
