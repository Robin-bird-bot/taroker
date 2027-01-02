import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { Card } from '../../cards/Card'
import { Dyed } from '../../feel/dyes/Dyed'
import { aimOff, aimTo } from '../../feel/arrow'
import { asset } from '../../assets'
import { level } from '../../feel/run'
import { middle, stage, useStage, type Spot } from '../../feel/stage'
import { sound } from '../../feel/sound'
import { useSettings } from '../../settings'
import { Confirm } from '../../table/Confirm'
import { FlagButton } from '../../table/BadMove'
import { Eyes } from '../../table/Eyes'
import { Ending } from '../../table/Ending'
import { LOW } from '../../table/fanLayout'
import { Fan, type Pointer } from '../../table/Fan'
import { FanSize } from '../../table/FanSize'
import { Pile } from '../../table/Pile'
import { Fitting } from '../../table/Fitting'
import { PixelPicture } from '../../table/PixelPicture'
import { screenStyle, type Screen } from '../../table/screen'
import { TableTop } from '../../table/TableTop'
import { thumb, useThumb } from '../../table/thumb'
import { TurnTimer } from '../../table/TurnTimer'
import { held, type LookedAt, type OnLook } from '../looking'
import { burdenArt, Pips, SkyName, Wins } from '../pieces'
import { signed } from '../words'
import type { PanelName, TableHand, TablePlayer, TableProps } from '../tableData'
import { Altar } from './Altar'
import type { Box } from './altarPlaces'
import { AtWork } from './AtWork'
import { Banners } from './Banners'
import { OnCard, Picture } from './Burdens'
import { Choice } from './Choice'
import { Circle } from './Circle'
import { AREA, columnsFor, EDGE, type Columns } from './columns'
import { Look, type Looking } from './Look'
import { ritualArt, RitualItem, RitualSquare } from './Rituals'
import { TableBorder } from './RareSky'
import { TableSky } from './Sky'
import { lettersFor, TheirHand, TurnLight, useYourTurn } from './Turn'
import { useCardWindow } from './useCardWindow'
import { EyeButton, useLook, ViewWindow } from './View'
import './taroker-table.css'
import './burdens.css'

const CARD_BACK = { kind: 'back', id: 'back', of: 'playing' } as const
const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`
/** The arrow from a Tarot you are aiming. A rival's is red. */
export const AIM = '#d9a7ff'
/** The arrow from a card or a Ritual whose power you are using. */
const POWER = '#ffb42e'
/** Something this small can still be hit by a finger that lands beside it, in pixels. */
const FINGER = 44

/** Players along the top, their hands in columns on the table, your fan and buttons below. See docs/TABLES.md. */
export function TarokerTable({ data, actions, covered, screen }: TableProps) {
  const [fan, setFan] = useState(LOW)
  /** How much higher the hand reaches than usual. */
  const [reach, setReach] = useState(0)
  const { players, choices, prompt, aiming, choice, altar, turn } = data
  const { shape } = screen
  const columns = columnsFor(screen, players.length, Math.max(...players.map(({ hands }) => hands.length)), players.some(({ gains }) => gains.length > 0))
  /** Nobody's when you only watch. Then your side of the table stays empty. */
  const yours = players.find(({ isYou }) => isYou)?.rituals ?? []
  const open = (panel: PanelName) => {
    setFan(LOW)
    actions.openPanel(panel)
  }
  const place = { left: u(columns.left), width: u(columns.width * players.length) }

  const { effects } = useSettings()
  const whole = useRef<HTMLDivElement>(null)
  useStage(whole, screen)
  // Upright, a big hand reaches past the buttons, so they make way for it.
  const lift = shape === 'upright' ? reach : 0
  const isThumb = useThumb()
  /** Cards that a finger has picked stand in a row above the hand. */
  const hasRow = isThumb && data.hand.some(({ picked }) => picked)

  useYourTurn(data, covered)
  const [isViewing, setViewing] = useState(false)
  /** The Ritual whose full card is being looked at. */
  const [looking, setLooking] = useState<Looking | null>(null)
  const look = (at: LookedAt | null, button: HTMLElement, isTap: boolean) => {
    const id = at && ('theme' in at ? `theme ${at.theme.id}` : 'held' in at ? `ritual ${at.held.id}` : 'why' in at ? `why ${button.closest<HTMLElement>('[data-seat]')?.dataset.seat ?? button.dataset.card ?? button.dataset.look}` : `won ${button.closest<HTMLElement>('[data-seat]')?.dataset.seat}`)
    if (!at || !id || (isTap && looking?.isTap && looking.id === id)) return setLooking(null)
    const table = whole.current!.getBoundingClientRect()
    const { left, right, top, bottom } = button.getBoundingClientRect()
    const inUnits = (pixels: number) => pixels / screen.u
    const [from, to] = [inUnits(left - table.left), inUnits(right - table.left)]
    setLooking({ id, at, isTap, x: (from + to) / 2, left: from, right: to, above: inUnits(top - table.top), below: inUnits(bottom - table.top) })
  }

  // The window belongs to a banner, or to a button at the circle or on the table, and one of them has just gone.
  const [isCircleUp, isChoosingThemes] = [data.circle !== null, data.banners !== null]
  useEffect(() => setLooking(null), [isCircleUp, isChoosingThemes])

  /** A card in your hand that Burdens did something to says what, while it is being looked at. */
  const onHot = useCardWindow(data.hand, looking, look)

  /** A window closes when what it belongs to has gone: a Ritual that is used up, or a card on the table with nothing wrong any more. */
  const isThere = ({ id, at }: Looking) => {
    if ('held' in at) return players.some(({ rituals }) => rituals.some((ritual) => ritual.id === at.held.id))
    const [, hand, card] = /^why (\d-\d+)-c(\d+)$/.exec(id) ?? []
    return !hand || players.some(({ hands }) => hands.some((each) => each.id === hand && each.cards[Number(card)]?.look))
  }

  // ---- Aiming a Tarot or a card power: point at something it can go on and an arrow shows. Click it, or drag a Tarot there.
  /** What the arrow is pointing at. */
  const [hot, setHot] = useState<string | null>(null)
  const inTable = (selector: string) => whole.current?.querySelector<HTMLElement>(selector)
  /** Where the arrow leaves a card in the fan, a Ritual, or a card on the table. */
  const tipOf = (id: string): Spot => {
    const [, hand, card] = /^(\d-\d+)-c(\d+)$/.exec(id) ?? []
    const onTable = inTable(hand ? `[data-hand="${hand}"] .hand-cards > :nth-child(${Number(card) + 1})` : `[data-ritual="${id}"]`)
    if (onTable) return middle(onTable)
    const rect = inTable(`.fan-area:not(.burn) [data-card="${id}"]`)?.getBoundingClientRect()
    if (!rect) return [window.innerWidth / 2, window.innerHeight - 4 * stage.u]
    return [rect.left + rect.width / 2, Math.min(rect.top + rect.height * 0.3, window.innerHeight - 3 * stage.u)]
  }
  const targetFrom = (element: Element | null) => element?.closest<HTMLElement>('[data-target]') ?? null
  /** With just one card to pick in a hand, anywhere on that hand will do. */
  const onlyOneIn = (element: Element) => {
    const there = element.closest('.hand')?.querySelectorAll<HTMLElement>('[data-target]')
    return there?.length === 1 ? there[0] : null
  }
  const targetAt = ({ clientX, clientY }: Pointer) =>
    document.elementsFromPoint(clientX, clientY).map(targetFrom).find((target) => target !== null && whole.current?.contains(target)) ?? null
  /** A finger is wider than a card in a small hand. What it just missed counts too. */
  const targetNear = ({ clientX, clientY }: Pointer): HTMLElement | null => {
    let best: { target: HTMLElement; far: number } | null = null
    for (const target of whole.current?.querySelectorAll<HTMLElement>('[data-target]') ?? []) {
      const { left, right, top, bottom } = target.getBoundingClientRect()
      const [x, y] = [Math.max(left - clientX, 0, clientX - right), Math.max(top - clientY, 0, clientY - bottom)]
      const isNear = x <= Math.max(0, FINGER - (right - left)) / 2 && y <= Math.max(0, FINGER - (bottom - top)) / 2
      if (isNear && Math.hypot(x, y) < (best?.far ?? Infinity)) best = { target, far: Math.hypot(x, y) }
    }
    return best?.target ?? null
  }
  const pointAt = (id: string, target: HTMLElement | null, otherwise: Pointer | null) => {
    const key = target?.dataset.target ?? null
    const spot = target && (target.querySelector('.hand-cards, .portrait') ?? target)
    const color = aiming?.by === 'ritual' ? POWER : AIM
    if (spot) aimTo(tipOf(id), middle(spot), color)
    else if (otherwise) aimTo(tipOf(id), [otherwise.clientX, otherwise.clientY], color)
    else aimOff()
    if (key && key !== hot) sound.riffle(7)
    setHot(key)
  }
  // With a finger, a Tarot aimed at a hand or a player waits until you confirm it.
  const [asked, setAsked] = useState<{ tarot: string; target: string } | null>(null)
  const isStillAsked = asked !== null && isThumb && !data.isBusy && data.aimable.includes(asked.tarot) && data.hand.some(({ id, picked }) => id === asked.tarot && picked)
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null)
  const ask = (tarot: string, target: string) => {
    if (!data.hand.find(({ id }) => id === tarot)?.picked) actions.pick(tarot)
    sound.pick(3)
    setAsked({ tarot, target })
  }
  /** Finds the target again: the table may have scrolled, or been drawn in another shape. */
  const showAsked = useEffectEvent(() => {
    const target = isStillAsked ? inTable(`[data-hand="${asked.target}"] .hand-cards, [data-seat="${asked.target.replace('seat-', '')}"] .portrait`) : null
    if (!target || !isStillAsked) return setSpot(null)
    const table = whole.current!.getBoundingClientRect()
    const { left, width, bottom } = (target.closest('.hand') ?? target).getBoundingClientRect()
    setSpot({ x: (left + width / 2 - table.left) / screen.u, y: (bottom - table.top) / screen.u + 1 })
    // The arrow ends below the button, which could not be read under it.
    aimTo(tipOf(asked.tarot), [left + width / 2, bottom + 7.5 * screen.u], AIM, { isStraight: true })
  })
  useLayoutEffect(() => {
    if (!isStillAsked) return setSpot(null)
    showAsked()
    // Once more when the Tarot has come to rest in the row above the hand.
    const timer = window.setTimeout(() => showAsked(), 200)
    return () => {
      window.clearTimeout(timer)
      aimOff()
    }
  }, [isStillAsked, asked, screen, fan.raised, lift])
  const isDragging = useRef(false)
  const stopAiming = () => {
    aimOff()
    setHot(null)
  }
  const onOver = (event: PointerEvent) => {
    if (!aiming || event.pointerType === 'touch' || isDragging.current) return
    pointAt(aiming.from, targetFrom(event.target as Element) ?? onlyOneIn(event.target as Element), null)
  }
  const onAimClick = (event: MouseEvent) => {
    if (!aiming || !(event.target instanceof Element) || event.target.closest('.confirm')) return
    const target = targetFrom(event.target) ?? onlyOneIn(event.target) ?? (event.detail === 0 || event.target.closest('button:not(.hand)') ? null : targetNear(event))
    // A click anywhere else calls a card power off.
    if (!target && aiming.by === 'ritual' && !event.target.closest('.powers, .fan-card')) actions.power(null)
    if (asked) setAsked(null)
    if (!target && !event.target.closest('.hand')) return
    // A click on a hand it cannot go on must not open that hand.
    event.preventDefault()
    event.stopPropagation()
    if (!target) return sound.drop()
    setFan(LOW)
    stopAiming()
    if (thumb() && aiming.by === 'tarot') ask(aiming.from, target.dataset.target!)
    else actions.aim(target.dataset.target!)
  }
  const isAiming = aiming !== null
  // The arrow goes as soon as the Tarot is put back or played.
  useEffect(() => {
    if (!isAiming) stopAiming()
  }, [isAiming])
  const isHot = (key: string) => key === (hot ?? (isStillAsked ? asked.target : null))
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
      className={`table tt ${shape} ${data.isWatching ? 'watched' : ''} ${choice ? 'choosing' : ''} ${altar ? 'at-altar' : ''} ${data.circle ? 'at-circle' : ''} ${data.banners ? 'with-banners' : ''} ${aiming?.by === 'ritual' ? 'powering' : ''} ${hasRow ? 'has-row' : ''} ${data.ending?.champions ? 'all-grey' : ''} ${effects === 'off' ? 'still' : ''} ${turn ? (turn.isYours ? 'has-turn my-turn' : 'has-turn their-turn') : ''} ${isAiming ? 'aiming-now' : ''} ${data.sky && data.sky.border !== 'plain' ? 'with-border' : ''}`}
      data-tier={data.sky?.tier}
      data-sky={data.sky?.id}
      style={{ ...screenStyle(screen), '--sk': data.sky?.hue, '--ss': data.sky?.saturation ?? 80, ...useLook() } as CSSProperties}
      inert={covered}
      onPointerOver={onOver}
      onPointerLeave={() => !isDragging.current && stopAiming()}
      onClickCapture={onAimClick}
    >
      <TableTop />
      {data.sky && <TableSky key={data.sky.id} sky={data.sky} number={data.skyNumber} screen={screen} />}
      {data.sky && data.sky.border !== 'plain' && <TableBorder key={`border-${data.sky.id}`} sky={data.sky} screen={screen} />}
      {turn && <TurnLight turn={turn} players={players} columns={columns} shape={shape} />}
      <ul className="seats" style={place}>
        {players.map((player, i) => {
          const key = `seat-${player.seat}`
          return <Seat key={player.seat} player={player} place={i} screen={screen} target={aiming?.targets.includes(key) ? key : undefined} isHot={isHot(key)} onLook={look} />
        })}
      </ul>
      <div ref={table} onScroll={() => showAsked()} className={`columns ${goesOnHands ? 'aiming' : ''}`} style={{ ...place, top: u(AREA[screen.shape].top), bottom: u(AREA[screen.shape].bottom) }}>
        {players.map((player) => (
          <ul key={player.seat} aria-label={`Hands played: ${player.name}`} style={{ '--c': player.color } as CSSProperties}>
            {player.hands.map((hand) => (
              <li key={hand.id} data-hand={hand.id} className={hand.isHidden ? 'unseen' : ''}>
                <PlayedHand
                  hand={hand}
                  columns={columns}
                  targets={aiming?.targets ?? []}
                  hot={hot ?? (isStillAsked ? asked.target : null)}
                  onLook={look}
                  onOpen={() => {
                    if (hand.faceDown === 'theirs') return sound.drop()
                    setFan(LOW)
                    actions.openHand(hand.id)
                  }}
                />
              </li>
            ))}
            {player.gains.length > 0 && (
              <li className="gains">
                {player.gains.map(({ key, name, ritual, points }) => (
                  <span key={key} data-gain={`${player.seat}-${key}`} role="img" aria-label={`${name}: ${signed(points)}`}>
                    {ritual ? <img src={asset(`art/${ritual.art}`)} alt="" /> : `${name} `}
                    {signed(points)}
                  </span>
                ))}
              </li>
            )}
          </ul>
        ))}
      </div>

      <ul className="your-rituals" aria-label="Your Rituals in play">
        {yours.map((held) => (
          <li key={held.id}>
            <RitualSquare held={held} onLook={look} />
          </li>
        ))}
        {Array.from({ length: Math.max(0, data.places - yours.length) }, (_, i) => (
          <li key={i} className="empty-place" />
        ))}
      </ul>
      {/* A game can be played without Rituals */}
      {data.places + data.rituals.length > 0 && (
        <button className="rituals-button" aria-label={`Rituals you hold: ${data.rituals.length}`} onClick={() => open('rituals')}>
          <img src={ritualArt('altar')} alt="" />
          Rituals
          <b>{data.rituals.length}</b>
        </button>
      )}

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
      <Eyes />
      <p className="sr-only" aria-live="polite">
        {data.spoken}
      </p>

      <button className="tb quiet help-button" aria-label="Poker hands" onClick={() => open('hands')}>
        ?
      </button>
      <EyeButton isOpen={isViewing} onClick={() => (sound.pick(2), setViewing(!isViewing))} />
      <button className="tb quiet log-button" onClick={() => open('log')}>
        Log
      </button>
      <FlagButton onClick={() => open('badMove')} />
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
        onPick={(id) => {
          setAsked(null)
          actions.pick(id)
        }}
        onArrange={actions.arrange}
        covered={covered || choice !== null}
        isIdle={data.ending !== null || altar !== null || data.circle !== null || data.banners !== null}
        specialName="Tarots"
        takesOut
        onLift={setReach}
        onHot={onHot}
        over={(id) => <OnCard look={data.hand.find((card) => card.id === id)?.look} />}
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
            if (thumb()) {
              if (target) ask(id, target.dataset.target!)
              else if (!data.hand.find((card) => card.id === id)?.picked) actions.pick(id)
            } else if (target) actions.aim(target.dataset.target!, id)
            else sound.drop()
          },
        }}
      />
      {spot && isStillAsked && !covered && (
        <Confirm
          {...spot}
          screen={screen}
          onClick={() => {
            setAsked(null)
            stopAiming()
            actions.aim(asked.target, asked.tarot)
          }}
        />
      )}
      {shape === 'computer' && <FanSize shape={shape} style={{ left: u(119), top: u(screen.height - 2.4), width: u(21.4), height: u(1.8) }} />}

      {data.powers.length > 0 && (
        <div className="powers" style={lift ? { translate: `0 ${u(-lift)}` } : undefined}>
          {data.powers.map(({ id, name, gives, ritual, theme, isOn }) => (
            <button key={id} className="power" aria-pressed={isOn} onClick={() => (setFan(LOW), actions.power(id))}>
              {ritual && <RitualItem ritual={ritual} />}
              {theme && <img className="burden-icon" src={burdenArt(`icon-${theme}`)} alt="" />}
              {name}
              {gives && <b>{gives}</b>}
            </button>
          ))}
        </div>
      )}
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
            <span className={prompt.color ? 'whose' : prompt.isDim ? 'dim' : ''} style={prompt.color ? ({ '--c': prompt.color, fontSize: lettersFor(prompt.text, shape) } as CSSProperties) : undefined}>
              {prompt.text}
            </span>
          )}
          {data.faceDown !== null && (
            <button className={`tb named turn-down ${data.faceDown ? 'gold' : 'quiet'}`} aria-pressed={data.faceDown} onClick={actions.turnDown}>
              Face down
            </button>
          )}
          {prompt.note && <small>{prompt.note}</small>}
        </div>
        <button
          className="tb go named gems"
          data-spot="play"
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
          data-spot="discard"
          disabled={!data.canDiscard}
          onClick={() => {
            setFan(LOW)
            actions.discard()
          }}
        >
          {data.hasSecondHand ? 'Done' : 'Discard'}
          {!data.hasSecondHand && <Pips {...data.discardsLeft} shape="crosses" label="discards" />}
        </button>
      </div>
      {data.isWatching && (
        <div className="watching">
          <span>
            <PixelPicture name="eye" />
            Watching
          </span>
          <button className="tb blue" onClick={actions.leave}>
            Leave
          </button>
        </div>
      )}
      {altar && <Altar altar={altar} sky={data.sky} screen={screen} ready={!covered && !data.isBusy} actions={actions} />}
      {aiming?.worker && !choice && <AtWork key={aiming.worker.name} worker={aiming.worker} screen={screen} avoid={() => targetBoxes(screen.u)} />}
      {data.banners && <Banners banners={data.banners} screen={screen} ready={!covered && !data.isBusy} actions={actions} onLook={look} />}
      {data.circle && <Circle circle={data.circle} screen={screen} onLook={look} />}
      {looking && !choice && !altar && isThere(looking) && <Look {...looking} screen={screen} onClose={() => setLooking(null)} />}
      {choice && <Choice key={choice.id} choice={choice} screen={screen} ready={!covered && !data.isBusy} onAnswer={actions.answer} comesTo={actions.comesTo} />}
      {isViewing && <ViewWindow shape={shape} onClose={() => setViewing(false)} />}
      {data.timer && <TurnTimer {...data.timer} runs={!data.isBusy} at={altar ? '.altar-begin' : choice ? '.choice .box' : '.choices'} onOut={actions.timeUp} />}
      {data.ending && (
        <Ending {...data.ending} screen={screen} y={(AREA[shape].top + screen.height - AREA[shape].bottom) / 2} edge={EDGE[shape].top} covered={covered} onDone={actions.next} />
      )}
    </div>
  )
}

/** Everything on the table that can be pointed at now, in units. */
function targetBoxes(unit: number): Box[] {
  const table = document.querySelector('.table')!.getBoundingClientRect()
  return [...document.querySelectorAll('.table [data-target]')].map((element) => {
    const { left, top, width, height } = element.getBoundingClientRect()
    return { x: (left - table.left) / unit, y: (top - table.top) / unit, wide: width / unit, high: height / unit }
  })
}

function Seat({ player, place, screen, target, isHot, onLook }: { player: TablePlayer; place: number; screen: Screen; target?: string; isHot: boolean; onLook: OnLook }) {
  const { name, color, person, score, wins, goal, won, rituals, away, isYou, isTurn, isWinner, isOut, cardsShown } = player
  const classes = ['seat', isYou && 'you', isTurn && 'turn', cardsShown !== null && 'acts', isWinner && 'winner-seat', isOut && 'out', isHot && 'hot', away === 'lost' && 'away', (isTurn || isWinner || target) && 'outlined'].filter(Boolean).join(' ')
  return (
    <li data-seat={player.seat} data-target={target} className={classes} style={{ '--c': color } as CSSProperties}>
      <Picture player={player} place={place} screen={screen} onLook={onLook}>
        {cardsShown !== null && <TheirHand key={player.seat} seat={player.seat} count={cardsShown} color={color} screen={screen} />}
      </Picture>
      <div className="who">
        <h2>
          <Fitting>
            <Dyed of={person}>{name}</Dyed>
          </Fitting>
          {away && <PixelPicture name={away === 'lost' ? 'plug' : 'chip'} label={away === 'lost' ? 'No connection' : 'The computer plays for them'} />}
        </h2>
        <b className="seat-score">{score}</b>
        <Wins name={name} wins={wins} goal={goal} won={won} onLook={onLook} />
        {/* Yours are at the bottom left, where they are larger */}
        {!isYou && (
          <span className="seat-rituals">
            {rituals.map((held) => (
              <RitualSquare key={held.id} held={held} onLook={onLook} />
            ))}
          </span>
        )}
      </div>
      {target && <button className="seat-target" aria-label={`Aim at ${name}`} />}
    </li>
  )
}

function PlayedHand({ hand, columns, targets, hot, onOpen, onLook }: { hand: TableHand; columns: Columns; targets: string[]; hot: string | null; onOpen: () => void; onLook: OnLook }) {
  const step = columns.step(hand.cards.length + hand.extras.length)
  const size = { '--card-w': u(columns.card), '--step': u(step - columns.card) } as CSSProperties
  const target = targets.includes(hand.id) ? hand.id : undefined
  /** Single cards of this hand that can be pointed at. The hand itself is then no button. */
  const isOpen = targets.some((key) => key.startsWith(`${hand.id}-`))
  const spot = (kind: 'c' | 't', index: number, name: string) => {
    const key = `${hand.id}-${kind}${index}`
    return targets.includes(key) && <button className={`spot ${hot === key ? 'hot' : ''}`} data-target={key} aria-label={name} />
  }
  const classes = ['hand', hot === hand.id && 'hot', isOpen && 'open', hand.faceDown].filter(Boolean).join(' ')
  const inside = (
    <>
      <span className="hand-cards" style={size}>
        {hand.cards.map(({ id, item, name, look }, i) =>
          isOpen || look ? (
            <span key={id} className="with-spot" data-look={`${hand.id}-c${i}`} {...(look && held({ why: look.why }, onLook))}>
              <Card item={item} game="taroker" decorative />
              <OnCard look={look} />
              {isOpen && spot('c', i, name)}
            </span>
          ) : (
            <Card key={id} item={item} game="taroker" decorative />
          ),
        )}
        {hand.cards.length === 0 && hand.extras.length === 0 && <span className="no-cards" />}
        {hand.extras.map(({ id, item, name, isUnder }, i) =>
          isUnder ? (
            <span key={id} className={`under ${isUnder}`}>
              <Card item={item} game="taroker" decorative />
            </span>
          ) : (
            <span key={id} className="extra">
              <Card item={item} game="taroker" showText={false} decorative />
              {spot('t', i, name)}
            </span>
          ),
        )}
      </span>
      <span className="hand-name">
        <span>{hand.name}</span> <b className={hand.mood > 0 ? 'gained' : hand.mood < 0 ? 'lost' : ''}>{hand.faceDown === 'theirs' ? '?' : hand.score}</b>
      </span>
    </>
  )
  if (isOpen) return <div className={classes}>{inside}</div>
  return (
    <button className={classes} data-target={target} onClick={onOpen}>
      {inside}
    </button>
  )
}
