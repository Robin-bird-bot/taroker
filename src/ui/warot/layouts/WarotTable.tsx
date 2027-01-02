import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { Card } from '../../cards/Card'
import { OwnedBy } from '../../cards/worn'
import { Dyed } from '../../feel/dyes/Dyed'
import { aimOff, aimTo } from '../../feel/arrow'
import { middle, stage, useStage, type Spot } from '../../feel/stage'
import { sound } from '../../feel/sound'
import { Confirm } from '../../table/Confirm'
import { Ending } from '../../table/Ending'
import { FlagButton } from '../../table/BadMove'
import { Eyes } from '../../table/Eyes'
import { Fan, type Pointer } from '../../table/Fan'
import { FanSize } from '../../table/FanSize'
import { LOW } from '../../table/fanLayout'
import { Pile } from '../../table/Pile'
import { PixelPicture } from '../../table/PixelPicture'
import { Banners } from '../../table/Podium'
import { COLORS, mySeat } from '../../table/people'
import { Portrait, Sitter } from '../../table/Portrait'
import { layersAt, letGoOf, taken, topLayer, type Press } from '../../table/press'
import { screenStyle, type Screen } from '../../table/screen'
import { TableTop } from '../../table/TableTop'
import { LivePicture } from '../../feel/LivePicture'
import { kick } from '../../feel/moves'
import { burst } from '../../feel/particles'
import { level } from '../../feel/run'
import { Doing } from '../pieces/Doing'
import { art } from '../pieces/art'
import { Icon, Look } from '../pieces/Look'
import { ELEMENTS, type Element as Kind } from '../spells/pictures'
import { TurnTimer } from '../../table/TurnTimer'
import { ManaBar, Orb, UseButton } from '../pieces/Mana'
import { TarotCard } from '../pieces/TarotCard'
import type { Message, PanelName, Side, TableActions, TableLane, TablePlayer, TableProps, UseInfo } from '../tableData'
import { MOST_BACKS, placesFor, type Box, type Places } from './places'
import { Arming } from './Arming'
import { Ground, GroundName } from './Ground'
import { Signs } from './Signs'
import { OpenedTome, SpellShelf, tomeTip, YourSpells } from './Spells'
import { Offered } from './Offered'
import { Turned } from './Turned'
import { useWindow } from './useWindow'
import { Window } from './Window'
import './warot-table.css'

const SIDES: Side[] = ['them', 'you']
/** Who sits on that side of the table. */
const seatOf = (side: Side) => (side === 'you' ? mySeat() : 1 - mySeat())
/** Attacking has a purple arrow, putting a card down a smaller teal one. */
const ATTACK = '#b98aff'
const PLACE = '#7fd6c2'
/** How far a press moves, in pixels, before it is a drag. */
const WOBBLE = 9

const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`
const at = ({ left, top, width, height }: Box): CSSProperties => ({ left: u(left), top: u(top), width: u(width), ...(height !== undefined && { height: u(height) }) })

const beneath = ({ left, top, width, height = 0 }: Box, gap: number) => ({ x: left + width / 2, y: top + height + gap })

/** The clock for your opening cards is only there for this many seconds at the end. */
const LAST = 10
/** So many of the open cards in the other player's hand are shown upright. */
const MOST_OPEN = 5

/** The battlefield in the middle, everything else around it. See docs/TABLES.md. */
export function WarotTable({ data, actions, covered, screen, wayOut, clock = { left: null, runs: false } }: TableProps) {
  const [fan, setFan] = useState(LOW)
  /** The lane an arrow snaps to while dragging. */
  const [aimed, setAimed] = useState<string | null>(null)
  const table = useRef<HTMLDivElement>(null)
  useStage(table, screen)
  const { lanes, players, message, extra } = data
  const { isWatching } = data
  const places = placesFor(screen, Math.max(players.you.lanes, players.them.lanes), isWatching, players.you.mostMana)
  const upright = screen.shape === 'upright'
  const { them, you } = players

  const open = (panel: PanelName) => {
    setFan(LOW)
    actions.openPanel(panel)
  }

  const find = (selector: string) => table.current?.querySelector<HTMLElement>(selector) ?? null
  /** The lane under the pointer, if what is being aimed can go there. */
  const targetAt = ({ clientX, clientY }: Pointer) =>
    document.elementsFromPoint(clientX, clientY).find((element) => element.matches('.lane[data-target] *'))?.closest<HTMLElement>('.lane') ?? null
  const snap = (from: Spot, pointer: Pointer, color: string, small: boolean) => {
    const target = targetAt(pointer)
    aimTo(from, target ? middle(target) : [pointer.clientX, pointer.clientY], color, { small })
    const key = target?.dataset.key ?? null
    if (key && key !== aimed) sound.riffle(7)
    setAimed(key)
  }
  const stopAiming = () => {
    aimOff()
    setAimed(null)
  }
  /** Where the arrow leaves a card in the hand. */
  const tipOf = (id: string): Spot => {
    const rect = find(`[data-card="${id}"]`)?.getBoundingClientRect()
    if (!rect) return [window.innerWidth / 2, window.innerHeight - 4 * stage.u]
    return [rect.left + rect.width / 2, Math.min(rect.top + rect.height * 0.3, window.innerHeight - 3 * stage.u)]
  }

  /** A card from the hand goes on the table, or attacks from where it is. */
  const attacksFromHand = lanes.some(({ side, isTarget }) => isTarget && side === 'them')
  const aimFromHand = (id: string, to: Spot) => aimTo(tipOf(id), to, attacksFromHand ? ATTACK : PLACE, { small: !attacksFromHand })

  // When a perk asks for a card in your hand, the hand comes up.
  // On a phone a raised hand lies over your lanes, which can be what is asked for too.
  const raisesHand = data.picksCard && !(data.picksInLanes && screen.shape !== 'computer')
  useEffect(() => {
    if (!raisesHand) return
    setFan({ raised: true, hot: null })
    return () => setFan(LOW)
  }, [raisesHand])

  // The card in the hand that a finger was last on can go in a lane at once, so the lanes light up for it.
  const focus = (fan.raised && fan.focus) || null
  const isAiming = useRef(false)
  const lightUp = useEffectEvent(() => {
    if (!isAiming.current) actions.hold(focus)
  })
  useEffect(() => lightUp(), [focus])
  /** What was in focus as the press began. A tap beside the hand lowers it before the finger lets go. */
  const focusAtPress = useRef<string | null>(null)

  // A press on the table. Dragging from one of your cards in play: the card stays put, and an arrow follows the pointer.
  const press = useRef<(Pointer & Press & { lane: number | null }) | null>(null)
  const [isDragging, setDragging] = useState(false)
  const reading = useWindow(table, data, covered || isDragging)
  const under = (spot: Pointer) => topLayer(layersAt(spot, 'data-key'))
  const laneOf = (key: string) => lanes.find(({ side, lane }) => `${side}-${lane}` === key)
  const onMove = useEffectEvent((event: PointerEvent) => {
    const from = press.current
    if (!from || from.lane === null) return
    if (!data.canAttack) return from.isDrag ? letGo() : undefined
    if (!from.isDrag) {
      if (Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) < WOBBLE) return
      from.isDrag = true
      setDragging(true)
      setFan(LOW)
      actions.lift(from.lane)
      return
    }
    const card = find(`[data-key="you-${from.lane}"]`)
    if (card) snap(middle(card), event, ATTACK, false)
  })
  const letGo = () => {
    if (press.current?.isDrag) {
      stopAiming()
      setDragging(false)
    }
    press.current = null
  }
  const onUp = useEffectEvent((event: PointerEvent) => {
    const from = press.current
    if (!from || !event.isPrimary) return
    const isOver = event.type === 'pointerup' && !covered
    const end = letGoOf(from, isOver ? under(event) : null, isOver && from.isDrag ? (targetAt(event)?.dataset.key ?? null) : null)
    letGo()
    if (end.do === 'use') actions.use(end.use)
    else if (end.do === 'tap') tap(end.place)
    else if (end.do === 'hit') {
      const [side, target] = end.target.split('-')
      actions.attack(from.lane!, side as Side, Number(target))
    }
    else if (end.do === 'putBack') actions.lift(null)
    // `pick`: it already was, when the drag began.
  })
  const tap = (key: string) => {
    const at = laneOf(key)
    if (!at) return
    setFan(LOW)
    actions.tapLane(at.side, at.lane, focusAtPress.current)
    focusAtPress.current = null
  }
  const beforeDown = useEffectEvent((event: PointerEvent) => void (focusAtPress.current = event.pointerType === 'touch' ? focus : null))
  const onDown = useEffectEvent((event: PointerEvent) => {
    if (!event.isPrimary) return
    letGo()
    if (covered || event.button !== 0 || taken.has(event)) return
    const on = under(event)
    const at = on?.place && laneOf(on.place)
    if (!on || !at) return
    const canDrag = at.side === 'you' && typeof at.lane === 'number' && at.card && data.canAttack && !on.use
    press.current = { clientX: event.clientX, clientY: event.clientY, on, lane: canDrag ? (at.lane as number) : null, isDrag: false }
    // Lets the arrow find the card under a finger that began on this one.
    if (event.target instanceof Element && event.target.hasPointerCapture(event.pointerId)) event.target.releasePointerCapture(event.pointerId)
  })
  useEffect(() => {
    const move = (event: PointerEvent) => onMove(event)
    const up = (event: PointerEvent) => onUp(event)
    const down = (event: PointerEvent) => onDown(event)
    const before = (event: PointerEvent) => beforeDown(event)
    window.addEventListener('pointerdown', before, true)
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointerdown', before, true)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      aimOff()
    }
  }, [])

  // Pointing at a target with a mouse shows the arrow before the click.
  const picked = lanes.find((lane) => lane.isPicked)
  const inHand = data.hand.find((card) => card.picked)
  const onOver = (event: ReactPointerEvent) => {
    if (event.pointerType === 'touch' || press.current?.isDrag) return
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('.lane[data-target]') : null
    if (!target) return aimOff()
    const tip = tomeTip(table.current)
    if (tip && data.openTome) aimTo(tip, middle(target), ELEMENTS[data.openTome.element as Kind].glow[1])
    else if (inHand) aimFromHand(inHand.id, middle(target))
    else if (extra) aimTo(middle(find(`[data-key="${extra.side}-${extra.lane}"]`)!), middle(target), ATTACK)
    else if (picked) aimTo(middle(find(`[data-key="you-${picked.lane}"]`)!), middle(target), ATTACK)
  }
  const ready = (data.openTome?.canUse ? data.openTome.key : null) ?? inHand?.id ?? (picked ? `lane ${picked.lane}` : extra && !extra.card ? null : extra ? 'sent' : null)
  // The arrow goes as soon as the card is put back or the turn ends.
  useEffect(() => {
    if (ready === null && !press.current?.isDrag) aimOff()
  }, [ready, data.canAttack])

  return (
    <div ref={table} className={`table wt ${screen.shape} ${data.ending?.champions ? 'all-grey' : ''} ${isWatching ? 'watched' : ''} ${you.slots > 0 ? 'with-spells' : ''} ${data.arming ? 'is-arming' : ''}`} style={screenStyle(screen)} inert={covered}>
      <div className="battlefield" style={{ left: u(places.side), right: u(places.side), top: u(places.top), bottom: u(places.bottom) }}>
        <TableTop />
        <Eyes />
      </div>
      {Array.from({ length: places.lanes }, (_, lane) => (
        <div key={lane} className={`lane-column ${lane === 1 ? 'light' : lane > 2 ? 'added' : ''}`} style={at(places.column(lane))} />
      ))}
      {data.ground && <Ground ground={data.ground} lanes={lanes} places={places} screen={screen} isPaused={covered || data.arming !== null} />}
      <div className="middle-line" style={at({ left: (screen.width - places.line) / 2, top: places.middle, width: places.line })} />

      {(isWatching ? SIDES : (['them'] as const)).map((side) => (
        <Rival key={side} side={side} player={players[side]} places={places} screen={screen} isWatched={isWatching} isChoosing={players[side].isChoosing && !data.step} hasWon={data.ending?.champions !== undefined && data.ending.won === false} />
      ))}

      {lanes.map(
        ({ side, lane, isStruck }) =>
          isStruck && (
            <div key={`${side}-struck`} className={`struck ${side}`} data-struck={side} style={at(places.struck(side, lane as number))}>
              <LivePicture kind="tower" />
              <b>
                <Icon name="i-atk" />
                +2
              </b>
            </div>
          ),
      )}
      <div className="lanes" onPointerOver={onOver} onPointerLeave={() => !press.current?.isDrag && aimOff()}>
        {[...lanes, ...(extra ? [extra] : [])].map((lane) => (
          <LaneCard
            key={`${lane.side}-${lane.lane}`}
            lane={lane}
            style={at(typeof lane.lane === 'number' ? places.lane(lane.side, lane.lane) : data.extraSpot ? places.around(data.extraSpot) : places.extra(lane.side))}
            isAimed={aimed === `${lane.side}-${lane.lane}`}
            actions={actions}
            onTap={() => tap(`${lane.side}-${lane.lane}`)}
          />
        ))}
      </div>

      {data.ground && <GroundName ground={data.ground} places={places} onRead={() => reading.pin({ item: 'ground' })} />}
      {SIDES.map((side) => (
        <Signs
          key={`${side}-signs`}
          side={side}
          player={players[side]}
          places={places}
          onRead={(item) => reading.pin({ item })}
          onUse={(plan) => {
            reading.pin(null)
            actions.usePlan(plan)
          }}
        />
      ))}
      {SIDES.map((side) => (
        <OwnedBy key={side} of={seatOf(side)}>
          <Shelf
            side={side}
            player={players[side]}
            places={places}
            uses={side === 'you' ? data.uses : []}
            onUse={actions.useTarot}
            onTap={(place, isTouch) => {
              // A finger reads about it first. The second tap opens them all, as a click does.
              if (isTouch && !reading.isPinned(side, place)) return reading.pin({ tarot: { side, place } })
              reading.pin(null)
              setFan(LOW)
              actions.openTarots(side)
            }}
          />
        </OwnedBy>
      ))}
      {SIDES.map((side) => {
        const { slots, spells } = players[side]
        const place = places.tomes(side, slots)
        if (!slots || !place) return null
        if (side === 'them' || isWatching) return <SpellShelf key={`${side}-spells`} side={side} slots={slots} count={spells} place={place} tomes={[]} />
        return <YourSpells key="your-spells" slots={slots} tomes={data.tomes} open={data.openTome} place={place} actions={actions} targetAt={targetAt} onAim={setAimed} onOpen={() => screen.shape !== 'computer' && setFan(LOW)} covered={covered} />
      })}
      {data.openTome && !covered && <OpenedTome tome={data.openTome} place={places.reading} actions={actions} />}
      {message.isWhoFirst ? (
        <WhoFirst message={message} people={[data.players.you.person, data.players.them.person]} onAnswer={actions.answer} />
      ) : (
        <MiddleMessage message={message} top={places.middle} paused={covered} onAnswer={actions.answer} />
      )}
      <p className="sr-only" aria-live="polite">
        {data.spoken}
      </p>

      {data.result && <Result {...data.result} top={places.middle} onDone={actions.next} />}
      {wayOut && (
        <button className="tb quiet way-out" onClick={actions.leave}>
          <PixelPicture name="eye" />
          {wayOut}
        </button>
      )}
      {!isWatching && (
        <>
          <button className="tb quiet log-button" onClick={() => open('log')}>
            Log
          </button>
          <FlagButton onClick={() => open('badMove')} />
          <button className="tb quiet menu-button" onClick={() => open('menu')}>
            Menu
          </button>
        </>
      )}
      {data.draw && (
        <button className={`tb quiet draw-button ${data.draw.isTheirs ? 'offered' : ''}`} aria-pressed={data.draw.isMine} onClick={actions.askDraw}>
          {data.draw.isMine ? 'Asked for draw' : data.draw.isTheirs ? 'Accept draw' : 'Ask for draw'}
        </button>
      )}
      {(['them', 'you'] as Side[]).flatMap((side) => {
        const deck = places.pileAt(side, 'deck')
        const lost = places.pileAt(side, 'lost')
        const { cardsInDeck, lost: cards, whose, back } = side === 'you' ? you : them
        if (!deck || !lost) return []
        const Deck = side === 'you' ? 'button' : 'div'
        return [
          <Deck
            key={`${side}-deck`}
            className={`wpile ${side === 'you' ? 'has-pile' : ''}`}
            data-pile={`${side}-deck`}
            style={{ ...at(deck), '--pw': places.pile } as CSSProperties}
            {...(side === 'you' && { disabled: !data.canDraw, 'aria-label': `Draw a card. ${cardsInDeck} left in your deck`, onClick: actions.draw })}
          >
            <Pile game="warot" count={cardsInDeck} top={back} />
            <span>
              {cardsInDeck}
              <em> left</em>
            </span>
            {side === 'you' && cardsInDeck > 0 && <b>Draw</b>}
          </Deck>,
          <button key={`${side}-lost`} className="wpile dim has-pile" data-pile={`${side}-lost`} style={{ ...at(lost), '--pw': places.pile } as CSSProperties} aria-label={`${whose} lost cards: ${cards.length}`} onClick={() => open(side === 'you' ? 'yourLost' : 'theirLost')}>
            <Pile game="warot" count={cards.length} top={cards.at(-1)?.item ?? back} under={cards.at(-2)?.item} messy />
            <span>
              {cards.length}
              <em> lost</em>
            </span>
          </button>,
        ]
      })}

      {!isWatching && <Fan
        game="warot"
        screen={screen}
        cards={data.hand}
        state={fan}
        onState={setFan}
        onPick={actions.pick}
        onTwice={actions.quickPlace}
        over={(id) => {
          const held = data.hand.find((card) => card.id === id)
          return held && <Look look={held.card.look} />
        }}
        onArrange={actions.arrange}
        covered={covered}
        sinks={screen.shape === 'sideways'}
        // On a phone held sideways it covers the lanes. While opening cards are placed it is needed again at once.
        lowersOnPick={screen.shape === 'sideways' && !lanes.some(({ isNext }) => isNext) ? 'always' : 'big'}
        aim={{
          can: (id) => data.hand.find((card) => card.id === id)?.canPlace ?? false,
          over: (id, pointer) => {
            isAiming.current = pointer !== null
            if (!pointer) {
              stopAiming()
              return actions.hold(null)
            }
            actions.hold(id)
            snap(tipOf(id), pointer, attacksFromHand ? ATTACK : PLACE, !attacksFromHand)
          },
          drop: (id, pointer) => {
            const target = targetAt(pointer)
            if (target) actions.place(id, target.dataset.side as Side, Number(target.dataset.lane))
          },
        }}
      />}
      {data.confirm && !covered && <Confirm {...beneath(places.lane(data.confirm.side, data.confirm.lane), upright ? 0.9 : 0.4)} screen={screen} onClick={actions.confirm} />}
      {screen.shape === 'computer' && !isWatching && <FanSize shape={screen.shape} style={at({ left: 115, top: screen.height - 2.4, width: 26.4, height: 1.8 })} />}
      {data.timer && <TurnTimer {...data.timer} left={clock.left} runs={clock.runs && !data.isBusy} at=".battlefield" isInside last={LAST} onOut={actions.timeUp} />}
      {reading.told && !covered && (
        <OwnedBy of={seatOf(reading.told.tarot?.side ?? 'you')}>
          <Window
            told={reading.told}
            screen={screen}
            onUse={(tarot) => {
              reading.pin(null)
              actions.useTarot(tarot)
            }}
          />
        </OwnedBy>
      )}
      {data.arming && !isWatching && <Arming arming={data.arming} places={places} screen={screen} colors={[them.color, you.color]} onArm={actions.arm} />}
      {data.offer && !isWatching && <Offered offer={data.offer} screen={screen} middle={(places.top + screen.height - places.bottom) / 2} onPick={actions.pick} />}
      {data.turned && <Turned key={`${data.turned.color} ${data.turned.id}`} turned={data.turned} />}
      {data.ending && <Ending {...data.ending} screen={screen} y={places.middle} covered={covered} onDone={actions.next} />}
    </div>
  )
}

interface RivalProps {
  side: Side
  player: TablePlayer
  places: Places
  screen: Screen
  isWatched: boolean
  isChoosing: boolean
  /** They have won the whole game. */
  hasWon: boolean
}

/** The opponent: portrait, the backs of their hand, and their name. In a round that you only watch, both players look like this. */
function Rival({ side, player, places, screen, isWatched, isChoosing, hasWon }: RivalProps) {
  const { name, color, person, away, back, isTurn, cardsInHand, cardsInDeck, cardsLeft, record, openHand } = player
  const count = Math.min(cardsInHand, MOST_BACKS)
  const backs = Array.from({ length: count }, (_, i) => {
    const place = places.backAt(i, count, side)
    return (
      place && (
        <div key={i} className="rival-card" style={{ ...at(place), rotate: `${place.angle}deg` }}>
          <Card item={openHand[i]?.item ?? back} game="warot" decorative={!openHand[i]} />
          {openHand[i] && <Look look={openHand[i].look} />}
        </div>
      )
    )
  })
  /** Where their hand is only a number, what everybody can see of it lies in front of them. */
  const open = openHand.slice(0, MOST_OPEN).map((card, i) => {
    const place = places.openAt(i)
    return (
      place && (
        <div key={i} className="rival-card rival-open" style={at(place)}>
          <Card item={card.item} game="warot" />
        </div>
      )
    )
  })
  return (
    <section className={`rival ${side} ${isTurn ? 'turn' : ''} ${hasWon ? 'crowned' : ''}`} style={{ '--c': color } as CSSProperties}>
      {!isWatched && backs}
      <div className={`rival-portrait ${isTurn || hasWon ? 'outlined' : ''} ${away === 'lost' ? 'away' : ''}`} style={{ top: u(side === 'you' ? screen.height : places.top) }}>
        {hasWon && <Banners person={person} pixel={(places.portrait * screen.u) / 88} />}
        <Sitter person={person} tall={places.portrait} u={screen.u} />
        {isChoosing && <Doing what="choosing" />}
      </div>
      {isWatched && backs}
      {open}
      <div className="rival-name">
        <h2>
          <Dyed of={person}>{name}</Dyed>
          {away && <PixelPicture name={away === 'lost' ? 'plug' : 'chip'} label={away === 'lost' ? 'No connection' : 'The computer plays for them'} />}
        </h2>
        {isWatched ? (
          <>
            <p className="rival-left" aria-label={`${cardsLeft} cards left`}>
              {/* Their cards come from here: there is no pile. */}
              <i data-pile={`${side}-deck`}>
                <Card item={back} game="warot" decorative />
                {[0, 1, 2, 3].map((corner) => (
                  <i key={corner} className="pile-corner" />
                ))}
              </i>
              {cardsLeft}
            </p>
            <p className="rival-record">{record}</p>
          </>
        ) : (
          <p className={screen.shape === 'upright' ? 'dim' : 'sr-only'}>
            {cardsInDeck} left, {cardsInHand} in hand
          </p>
        )}
      </div>
    </section>
  )
}

/** How long it says who won a round that you watched, before the board comes back. */
const RESULT = 2300
/** "Sam won the round", across the middle, with a small burst in their colour. */
function Result({ text, color, top, onDone }: { text: string; color: string | null; top: number; onDone: () => void }) {
  const strip = useRef<HTMLParagraphElement>(null)
  const done = useEffectEvent(onDone)
  useEffect(() => {
    kick(strip.current, 1.25, 240)
    if (color && strip.current) {
      sound.win(1)
      if (level()) burst(middle(strip.current), { n: 40, colors: [color, '#fbf1de', '#f2b632'], speed: 3, up: 1, life: 44, spread: 32 * stage.u })
    } else sound.even()
    const timer = window.setTimeout(() => done(), RESULT)
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <p ref={strip} className="watched-result" role="status" style={{ top: u(top), '--c': color ?? '#fff6e6' } as CSSProperties}>
      {text}
    </p>
  )
}

interface ShelfProps {
  side: Side
  player: TablePlayer
  places: Places
  uses: UseInfo[]
  onUse: (tarot: string) => void
  onTap: (place: number, isTouch: boolean) => void
}

/** A player's three places for Tarots, and their mana. */
function Shelf({ side, player: { name, whose, tarots, asleep, mana, mostMana }, places, uses, onUse, onTap }: ShelfProps) {
  const [width, step] = places.tarot[side]
  const isTouch = useRef(false)
  return (
    <>
      <div className={`shelf ${side}`} style={{ ...at(places.tarots(side)), gap: u(step - width), '--shelf': width } as CSSProperties}>
        {[0, 1, 2].map((place) => {
          const tarot = tarots[place]
          const use = tarot && uses.find(({ id }) => id === tarot.id)
          return tarot ? (
            <div key={place} className={`shelf-tarot ${tarot.id === asleep ? 'asleep' : ''}`} data-shelf={`${side}-${place}`} data-owned={tarot.id}>
              <button
                className="shelf-open"
                aria-label={`${whose} Tarot: ${tarot.name}${tarot.id === asleep ? '. It does nothing in this round' : ''}`}
                onPointerDown={(event) => void (isTouch.current = event.pointerType === 'touch')}
                onClick={(event) => onTap(place, isTouch.current && event.detail !== 0)}
              >
                <TarotCard tarot={tarot} />
              </button>
              {tarot.id === asleep && <img className="px null-sign" src={art('items/signs/null')} alt="" draggable={false} />}
              {use && <UseButton use={use} onUse={() => onUse(use.id)} />}
            </div>
          ) : (
            <i key={place} className="shelf-empty" />
          )
        })}
      </div>
      <div className="mana" data-mana={side} style={{ ...at(places.mana(side)), '--orb': places.orb[side] } as CSSProperties}>
        <ManaBar mana={mana} most={mostMana} name={name} />
      </div>
    </>
  )
}

interface LaneProps {
  lane: TableLane
  style: CSSProperties
  isAimed: boolean
  actions: TableActions
  onTap: () => void
}

/** Presses on it are worked out by the table. Only the keyboard uses the buttons' own clicks, which have no `detail`. */
function LaneCard({ lane: { side, lane, place, card, isUp, isPicked, isChosen, isTarget, isNext, waits, uses }, style, isAimed, actions, onTap }: LaneProps) {
  const states = { up: isUp, picked: isPicked, aimed: isAimed, next: isNext, waiting: waits !== null, sent: typeof lane !== 'number' }
  return (
    <div
      className={`lane ${side} ${Object.entries(states).flatMap(([name, on]) => (on ? [name] : [])).join(' ')}`}
      style={style}
      data-key={`${side}-${lane}`}
      data-side={side}
      data-lane={lane}
      data-target={isTarget || undefined}
    >
      <div className="lane-face">
        <button className="lane-tap" data-card={(card && waits) ?? undefined} aria-label={`${place}: ${card?.name ?? 'empty'}`} aria-pressed={side === 'you' && card ? isPicked : undefined} onClick={(event) => event.detail === 0 && onTap()}>
          {card ? (
            <>
              <Card item={card.item} game="warot" decorative />
              <Look look={card.look} />
            </>
          ) : (
            <i className="lane-empty" />
          )}
          {isChosen && <i className="spell-chosen" />}
        </button>
        {uses.length > 0 && (
          <div className="uses">
            {uses.map(({ id, name, text, cost, orAny, reason }) => (
              <button key={id} className="tb go named gems use" data-use={id} aria-label={`${name}: ${text}`} disabled={reason !== null} onClick={(event) => event.detail === 0 && actions.use(id)}>
                {name}
                {cost.length > 0 && (
                  <span className="use-cost">
                    {cost.map((color, i) => (
                      <Orb key={i} color={color} />
                    ))}
                    {orAny !== undefined && <small>or any {orAny}</small>}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/** You lost your last round, so you pick who goes first. */
function WhoFirst({ message: { text, answers }, people, onAnswer }: { message: Message; people: TablePlayer['person'][]; onAnswer: (id: string) => void }) {
  return (
    <div className="who-first" role="group" aria-label={text}>
      <h2>{text}</h2>
      <div>
        {answers.map(({ id, label }, i) => (
          <button key={id} data-answer={id} style={{ '--own': COLORS[people[i].color] } as CSSProperties} onClick={() => onAnswer(id)}>
            <Portrait person={people[i]} />
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

function MiddleMessage({ message: { text, answers, timer }, top, paused, onAnswer }: { message: Message; top: number; paused: boolean; onAnswer: (id: string) => void }) {
  if (!text && answers.length === 0) return null
  return (
    <div className={`say ${answers.some(({ amount }) => amount) ? 'amounts' : ''}`} style={{ top: u(top) }}>
      {text && <span>{text}</span>}
      {timer !== null && (
        <span className="time" role="timer" aria-label="Time to look">
          <i style={{ animationDuration: `${timer}ms`, animationPlayState: paused ? 'paused' : 'running' }} onAnimationEnd={() => onAnswer(answers[0].id)} />
        </span>
      )}
      {answers.map(({ id, label, isDanger, isOff, amount }) => (
        <button key={id} className={`tb named ${isDanger ? 'go' : timer !== null ? 'gold' : ''}`} data-answer={id} disabled={isOff} aria-label={amount ? `${amount.mana} mana, ${amount.damage} damage` : undefined} onClick={() => onAnswer(id)}>
          {amount ? (
            <span className="spell-amount">
              <Orb color="blue" />
              {amount.mana}
              <b>−{amount.damage}</b>
            </span>
          ) : (
            label
          )}
        </button>
      ))}
    </div>
  )
}
