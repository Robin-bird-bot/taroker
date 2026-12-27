import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { Card } from '../../cards/Card'
import { aimOff, aimTo } from '../../feel/arrow'
import { level } from '../../feel/run'
import { middle, stage, useStage, type Spot } from '../../feel/stage'
import { sound } from '../../feel/sound'
import { useSettings } from '../../settings'
import { Ending } from '../../table/Ending'
import { BIGGEST, FAN, LOW } from '../../table/fanLayout'
import { Fan, type Pointer } from '../../table/Fan'
import { FanSize } from '../../table/FanSize'
import { Pile } from '../../table/Pile'
import { Portrait } from '../../table/Portrait'
import { screenStyle } from '../../table/screen'
import { TableTop } from '../../table/TableTop'
import { Pips, SkyName, Wins } from '../pieces'
import type { PanelName, TableHand, TablePlayer, TableProps } from '../tableData'
import { Choice } from './Choice'
import { AREA, columnsFor, type Columns } from './columns'
import { TableSky } from './Sky'
import './taroker-table.css'

const CARD_BACK = { kind: 'back', id: 'back', of: 'playing' } as const
const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`
/** The arrow from a Tarot you are aiming. A rival's is red. */
export const AIM = '#d9a7ff'

/** Players along the top, their hands in columns on the table, your fan and buttons below. See docs/TABLES.md. */
export function TarokerTable({ data, actions, covered, screen }: TableProps) {
  const [fan, setFan] = useState(LOW)
  const { fanSize } = useSettings()
  const { players, choices, prompt, aiming, choice } = data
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

  // ---- Aiming a Tarot: point at something it can go on and an arrow shows. Click it, or drag the card there.
  /** What the arrow is pointing at. */
  const [hot, setHot] = useState<string | null>(null)
  const inFan = (id: string) => whole.current?.querySelector<HTMLElement>(`.fan-area:not(.burn) [data-card="${id}"]`)
  /** Where the arrow leaves a card in the fan. */
  const tipOf = (id: string): Spot => {
    const rect = inFan(id)?.getBoundingClientRect()
    if (!rect) return [window.innerWidth / 2, window.innerHeight - 4 * stage.u]
    return [rect.left + rect.width / 2, Math.min(rect.top + rect.height * 0.3, window.innerHeight - 3 * stage.u)]
  }
  const targetFrom = (element: Element | null) => element?.closest<HTMLElement>('[data-target]') ?? null
  const targetAt = ({ clientX, clientY }: Pointer) =>
    document.elementsFromPoint(clientX, clientY).map(targetFrom).find((target) => target !== null && whole.current?.contains(target)) ?? null
  const pointAt = (id: string, target: HTMLElement | null, otherwise: Pointer | null) => {
    const key = target?.dataset.target ?? null
    const spot = target?.querySelector('.hand-cards, .portrait')
    if (spot) aimTo(tipOf(id), middle(spot), AIM)
    else if (otherwise) aimTo(tipOf(id), [otherwise.clientX, otherwise.clientY], AIM)
    else aimOff()
    if (key && key !== hot) sound.riffle(7)
    setHot(key)
  }
  const isDragging = useRef(false)
  const stopAiming = () => {
    aimOff()
    setHot(null)
  }
  const onOver = (event: PointerEvent) => {
    if (!aiming || event.pointerType === 'touch' || isDragging.current) return
    pointAt(aiming.tarot, targetFrom(event.target as Element), null)
  }
  const onAimClick = (event: MouseEvent) => {
    if (!aiming || !(event.target instanceof Element)) return
    const target = targetFrom(event.target)
    if (!target && !event.target.closest('.hand')) return
    // A click on a hand it cannot go on must not open that hand.
    event.preventDefault()
    event.stopPropagation()
    if (!target) return sound.drop()
    setFan(LOW)
    stopAiming()
    actions.aim(target.dataset.target!)
  }
  const isAiming = aiming !== null
  // The arrow goes as soon as the Tarot is put back or played.
  useEffect(() => {
    if (!isAiming) stopAiming()
  }, [isAiming])
  const goesOnHands = aiming !== null && !aiming.targets.some((id) => id.startsWith('seat-'))

  const table = useRef<HTMLDivElement>(null)
  // On a phone the table scrolls. Bring the hand that was just played into view.
  useEffect(() => {
    const box = table.current!
    const hand = box.querySelector<HTMLElement>(`[data-hand="${data.newest}"]`)
    if (!hand) box.scrollTo({ top: 0 })
    else box.scrollTo({ top: hand.offsetTop + hand.offsetHeight - box.clientHeight, behavior: level() ? 'smooth' : 'auto' })
  }, [data.newest, screen.shape])

  return (
    <div
      ref={whole}
      className={`table tt ${shape} ${choice ? 'choosing' : ''}`}
      style={screenStyle(screen)}
      inert={covered}
      onPointerOver={onOver}
      onPointerLeave={() => !isDragging.current && stopAiming()}
      onClickCapture={onAimClick}
    >
      <TableTop />
      {data.sky && <TableSky key={data.sky.id} sky={data.sky} screen={screen} />}
      <ul className="seats" style={place}>
        {players.map((player) => {
          const key = `seat-${player.seat}`
          return <Seat key={player.seat} player={player} target={aiming?.targets.includes(key) ? key : undefined} isHot={hot === key} />
        })}
      </ul>
      <div ref={table} className={`columns ${goesOnHands ? 'aiming' : ''}`} style={{ ...place, top: u(AREA[screen.shape].top), bottom: u(AREA[screen.shape].bottom) }}>
        {players.map((player) => (
          <ul key={player.seat} aria-label={`Hands played: ${player.name}`} style={{ '--c': player.color } as CSSProperties}>
            {player.hands.map((hand) => (
              <li key={hand.id} data-hand={hand.id} className={hand.isHidden ? 'unseen' : ''}>
                <PlayedHand
                  hand={hand}
                  columns={columns}
                  target={aiming?.targets.includes(hand.id) ? hand.id : undefined}
                  isHot={hot === hand.id}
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

      <button className="legend" onClick={() => open('sky')} disabled={!data.sky}>
        {data.round}
        {data.sky && (
          <>
            {' · '}
            <b>
              <SkyName name={data.sky.name} />
            </b>
          </>
        )}
      </button>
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
        covered={covered || choice !== null}
        specialName="Tarots"
        scale={fanSize}
        aim={{
          can: (id) => data.aimable.includes(id),
          over: (id, at) => {
            isDragging.current = at !== null
            actions.hold(at ? id : null)
            if (at) pointAt(id, targetAt(at), at)
            else stopAiming()
          },
          drop: (id, at) => {
            const target = targetAt(at)
            if (target) actions.aim(target.dataset.target!, id)
            else sound.drop()
          },
        }}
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
            <span className={prompt.isDim ? 'dim' : ''}>{prompt.text}</span>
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
      {choice && <Choice key={choice.cards.map(({ id }) => id).join()} choice={choice} screen={screen} ready={!covered && !data.isBusy} onAnswer={actions.answer} />}
      {data.ending && (
        <Ending {...data.ending} screen={screen} y={(AREA[shape].top + screen.height - AREA[shape].bottom) / 2} covered={covered} onDone={actions.next} />
      )}
    </div>
  )
}

/* Later phases: an opponent's Rituals, relics and items go in the free space to the right of `who`, or on the
   portrait's lower edge on an upright phone. Yours, and the button for the Rituals you hold, go at the bottom left. */
function Seat({ player, target, isHot }: { player: TablePlayer; target?: string; isHot: boolean }) {
  const { name, color, score, won, isTurn, isWinner, isOut } = player
  const classes = ['seat', isTurn && 'turn', isWinner && 'winner-seat', isOut && 'out', isHot && 'hot'].filter(Boolean).join(' ')
  return (
    <li data-seat={player.seat} data-target={target} className={classes} style={{ '--c': color } as CSSProperties}>
      <Portrait />
      <div className="who">
        <h2>{name}</h2>
        <b className="seat-score">{score}</b>
        <Wins won={won} />
      </div>
      {target && <button className="seat-target" aria-label={`Aim at ${name}`} />}
    </li>
  )
}

function PlayedHand({ hand, columns, target, isHot, onOpen }: { hand: TableHand; columns: Columns; target?: string; isHot: boolean; onOpen: () => void }) {
  const step = columns.step(hand.cards.length + hand.extras.length)
  const size = { '--card-w': u(columns.card), '--step': u(step - columns.card) } as CSSProperties
  return (
    <button className={`hand ${isHot ? 'hot' : ''}`} data-target={target} onClick={onOpen}>
      <span className="hand-cards" style={size}>
        {hand.cards.map(({ id, item }) => (
          <Card key={id} item={item} game="taroker" decorative />
        ))}
        {hand.extras.map(({ id, item, isBurned }) =>
          isBurned ? (
            <span key={id} className="burned">
              <Card item={item} game="taroker" decorative />
            </span>
          ) : (
            <span key={id} className="extra">
              <Card item={item} game="taroker" showText={false} decorative />
            </span>
          ),
        )}
      </span>
      <span className="hand-name">
        <span>{hand.name}</span> <b className={hand.mood > 0 ? 'gained' : hand.mood < 0 ? 'lost' : ''}>{hand.score}</b>
      </span>
    </button>
  )
}
