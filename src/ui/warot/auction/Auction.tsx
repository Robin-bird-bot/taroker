import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import type { Person } from '../../../engine/people'
import type { SpoilAim } from '../../../games/warot/auction'
import type { WarotAction } from '../../../games/warot/rules'
import { plainText } from '../../cards/PixelTarot'
import { EmberSpace } from '../../door/Backdrop'
import { Dyed } from '../../feel/dyes/Dyed'
import { musicOfAuction } from '../../feel/music'
import { begin, level, STOPPED } from '../../feel/run'
import { sound } from '../../feel/sound'
import { living } from '../../feel/texture'
import { PixelPicture } from '../../table/PixelPicture'
import { Portrait, Sitter } from '../../table/Portrait'
import type { Screen } from '../../table/screen'
import { useThumb } from '../../table/thumb'
import { COLORS } from '../../table/people'
import { useShow } from '../../table/useShow'
import { Doing } from '../pieces/Doing'
import { SpoilCard, WareCard } from '../pieces/Ware'
import { art } from '../pieces/art'
import { auctionInfo, isAtAuction, type AuctionInfo, type AuctionScene, type LotInfo, type SeatInfo } from './auctionData'
import { fitToWindow, layCloth, matPicture } from './cloth'
import { flameAt } from '../../feel/flames'
import { Gem, gemLook, Pouch } from './gems'
import { OpenPack } from './OpenPack'
import { auctionPlaces, type AuctionPlaces, type Area } from './places'
import { Gems, Kinds, Look, Tray } from './sheets'
import { isNothing, isStop, leave, openOthers, playAuction, quicken } from './shows'
import { Standoff } from './Standoff'
import { pitchTent } from './tent'
import '../../feel/auction.css'

/*
 * The auction: a cloth over the table you have just fought on, the lots on it, and everybody behind its far edge. It is
 * drawn from what the rules say. What you do goes to them, and what comes back is played out from one view to the next.
 * From design/feel/warot-auction.js.
 */

interface Props {
  scene: AuctionScene
  /** Everyone at it, by seat. */
  people: Person[]
  /** Who sits at the other auction of a tournament. */
  elsewhere?: Person[]
  screen: Screen
  /** The game has gone on already. What is on the screen is the last of it. */
  isOver?: boolean
  /** It lies over your own table. In a tournament there is only the sky under it. */
  hasTable: boolean
  act: (action: WarotAction) => boolean
  /** Something is open over it. */
  isCovered: boolean
  onMenu: () => void
  /** Everything is over, and the cloth is gone. */
  onDone: () => void
  /** Is told whether something is being shown. */
  others: (isBusy: boolean) => ReactNode
}

/** How long whoever only watches sees how it ended, in milliseconds. */
const LOOK = 3200
/** A finger or a mouse has to move this far before a gem comes along. */
const LIFT = 8

const at = ({ x, y, w, h }: Area): CSSProperties => ({ left: `calc(${x} * var(--u))`, top: `calc(${y} * var(--u))`, width: `calc(${w} * var(--u))`, height: `calc(${h} * var(--u))` })

/** Only what is to be seen here: that somebody else has opened a pack already is nothing new. */
function useNews(scene: AuctionScene): AuctionScene {
  const { auction, step, players, goods } = scene
  const isOver = auction.stage === 'over'
  const about = JSON.stringify(isOver ? [auction, step?.type === 'arrange' ? 'arrange' : step] : [auction, players.map(({ pouches, spoils }) => [pouches, spoils]), goods, scene.log.length])
  const [kept, setKept] = useState({ about, scene })
  if (kept.about === about) return kept.scene
  setKept({ about, scene })
  return scene
}

export function Auction({ scene, people, elsewhere = [], screen, isOver = false, hasTable, act, isCovered, onMenu, onDone, others }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const latest = useNews(scene)
  const { view, busy } = useShow<AuctionScene>(latest, playAuction, { before: () => (latest.auction.stage === 'viewing' && level() ? { ...latest, isComing: true } : null), isNothing, isStop })
  const { you, watching, auction, settings } = view
  const info = auctionInfo(view, people)
  const isTent = settings.place === 1
  const places = auctionPlaces(screen, { people: info.seats.length, lots: info.lots.length, isTent, hasFalse: settings.fake > 0 })
  const isThumb = useThumb()

  /** A click looks at a lot instead of bidding on it. */
  const [isViewing, setViewing] = useState(false)
  const [gem, setGem] = useState<number | null>(null)
  const [lot, setLot] = useState<string | null>(null)
  const [pointed, setPointed] = useState<string | null>(null)
  const [sheet, setSheet] = useState<{ type: 'look'; lot: string } | { type: 'tray' } | { type: 'gems' | 'kinds'; spoil: string } | null>(null)
  /** A spoil that is waiting for a lot. */
  const [aiming, setAiming] = useState<string | null>(null)
  /** What was on the table when something of yours was sent. Nothing else is, until that has changed. */
  const [sent, setSent] = useState<AuctionScene | null>(null)
  const [isLeaving, setLeaving] = useState(false)
  const drag = useRef<{ gem: number; x: number; y: number; element: HTMLElement | null; wasDragged: number }>({ gem: -1, x: 0, y: 0, element: null, wasDragged: 0 })

  const isFree = !busy && !isCovered && sent !== view && !watching
  const isViewingStage = info.stage === 'viewing'
  const canBid = isFree && info.isYourTurn && info.laid < info.most
  const aims = aiming === null ? null : (info.spoils.find(({ id }) => id === aiming)?.aims ?? [])
  const isBidding = info.stage === 'bidding'

  const send = (action: WarotAction) => {
    setGem(null)
    if (act(action)) setSent(view)
    else sound.drop()
  }
  const bid = (on: LotInfo, worth: number) => {
    if (!canBid || on.isShut || !info.purse?.some((one) => one.gem === worth && one.count > 0)) return sound.drop()
    setLot(on.key)
    send({ type: 'bid', seat: you, lot: on.key, gem: worth })
  }
  const spoil = (id: string, aim: SpoilAim) => send({ type: 'spoil', seat: you, spoil: id, ...aim })
  const play = (id: string) => {
    const [first] = info.spoils.find((one) => one.id === id)?.aims ?? []
    setSheet(null)
    if (first?.gems) setSheet({ type: 'gems', spoil: id })
    else if (first?.kind) setSheet({ type: 'kinds', spoil: id })
    else if (first?.lot !== undefined) {
      setAiming(id)
      setLot(null)
      setGem(null)
    } else spoil(id, {})
  }
  const clickLot = (on: LotInfo) => {
    if (aiming !== null) {
      setAiming(null)
      if (!aims?.some((aim) => aim.lot === on.key)) return sound.drop()
      sound.pick(4)
      return spoil(aiming, { lot: on.key })
    }
    if (on.isGone) return
    if (isViewing || isViewingStage) {
      sound.pick(3)
      return setSheet({ type: 'look', lot: on.key })
    }
    if (gem !== null && canBid) return bid(on, gem)
    sound.pick(lot === on.key ? 1 : 2)
    setLot(lot === on.key ? null : on.key)
  }
  const clickGem = (worth: number) => {
    if (!canBid) return
    setViewing(false)
    const on = info.lots.find(({ key }) => key === lot)
    // The card first, and then the gem.
    if (gem === null && on && !isThumb) return bid(on, worth)
    sound.pick(gem === worth ? 1 : 4)
    setGem(gem === worth ? null : worth)
  }
  const passOrReady = () => {
    if (!isFree) return
    if (isViewingStage && !info.isReady) {
      sound.ready(2)
      send({ type: 'ready', seat: you })
    } else if (info.isYourTurn) send({ type: 'pass', seat: you })
  }
  const look = (isOn: boolean) => {
    sound.pick(isOn ? 3 : 2)
    setViewing(isOn)
    setGem(null)
    setLot(null)
  }

  // ---------- A gem that is dragged onto a lot ----------
  const lotUnder = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('.auc-lot')?.dataset.lot ?? null
  const grab = (event: PointerEvent, worth: number) => {
    if (canBid) drag.current = { gem: worth, x: event.clientX, y: event.clientY, element: null, wasDragged: 0 }
  }
  const pull = (event: PointerEvent) => {
    const held = drag.current
    if (held.gem < 0) return
    if (!held.element) {
      if (Math.hypot(event.clientX - held.x, event.clientY - held.y) < LIFT) return
      held.element = document.createElement('img')
      ;(held.element as HTMLImageElement).src = art(gemLook(held.gem).picture)
      held.element.className = 'px auc-flying'
      held.element.style.width = held.element.style.height = `${8 * screen.u}px`
      root.current!.append(held.element)
      sound.pick(3)
      setGem(held.gem)
    }
    held.element.style.transform = `translate(${event.clientX - 4 * screen.u}px, ${event.clientY - 6 * screen.u}px)`
    setPointed(lotUnder(event.clientX, event.clientY))
  }
  const letGo = (event: PointerEvent, isDropped: boolean) => {
    const { element, gem: worth } = drag.current
    drag.current = { ...drag.current, gem: -1, element: null }
    if (!element) return
    element.remove()
    drag.current.wasDragged = performance.now()
    setGem(null)
    const on = isDropped ? info.lots.find(({ key }) => key === lotUnder(event.clientX, event.clientY)) : undefined
    if (on) bid(on, worth)
  }

  // ---------- Keys ----------
  const press = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (isCovered || sheet || event.repeat) return
    const worth = '12345'.includes(event.key) ? info.purse?.[Number(event.key) - 1] : undefined
    const on = info.lots.find(({ key }) => key === lot)
    if ((event.key === 'v' || event.key === 'V') && info.stage !== 'over' && !watching) look(!isViewing)
    else if (worth && on && canBid) bid(on, worth.gem)
    else if (event.key === 'Escape') {
      setAiming(null)
      setGem(null)
      setLot(null)
    } else return
    event.preventDefault()
  })
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => press(event)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // ---------- After the results ----------
  const ownPacks = view.step?.type === 'settled' && auction.lots.some(({ ware, end }) => 'pack' in ware && end?.winner === you)
  const canGoOn = !busy && info.stage === 'over' && !ownPacks && (view.step?.type === 'settled' || Boolean(watching))
  const goOn = useEffectEvent(() => {
    if (watching) return finish()
    act({ type: 'seen', seat: you })
  })
  const finish = useEffectEvent(() => setLeaving(true))
  // Packs open for everybody at the same time, so yours do not wait for a click.
  useEffect(() => {
    if (busy || !ownPacks || isCovered) return
    begin(openOthers(view))
    goOn()
  }, [busy, ownPacks, isCovered, view])
  useEffect(() => {
    if (!canGoOn || !watching) return
    const timer = window.setTimeout(() => goOn(), LOOK)
    return () => window.clearTimeout(timer)
  }, [canGoOn, watching])
  const isDone = !busy && !watching && (isOver || !isAtAuction(view))
  useEffect(() => {
    if (isDone) finish()
  }, [isDone])
  const cloth = useRef<{ leave: () => void } | null>(null)
  const isGone = useEffectEvent(onDone)
  useEffect(() => {
    if (!isLeaving) return
    let isOn = true
    musicOfAuction('off')
    cloth.current?.leave()
    void leave(hasTable)
      .catch((error: unknown) => {
        if (error !== STOPPED) console.error(error)
      })
      .finally(() => isOn && isGone())
    return () => void (isOn = false)
  }, [isLeaving, hasTable])
  useEffect(() => {
    musicOfAuction('on')
    return () => musicOfAuction('off')
  }, [])

  const shown = info.lots.find(({ key }) => key === (pointed ?? lot))
  const canPlay = isFree && aiming === null && ((isViewingStage && !info.isReady) || info.isYourTurn)
  const style = {
    '--u': `${screen.u}px`, '--f': `${screen.f}px`, '--lot': places.lot, '--gap': places.gap, '--bids': places.bids, '--columns': places.columns, '--top': places.top, '--row-gap': places.rowGap,
    '--edge': places.edge, '--between': places.between, '--person': places.person,
  } as CSSProperties
  return (
    <div
      ref={root}
      className={`auc-screen ${screen.shape} ${isTent ? 'in-tent' : 'on-cloth'} ${hasTable ? 'over-table' : ''} ${places.isTight ? 'is-tight' : ''}`}
      style={style}
      role="dialog"
      aria-modal="true"
      aria-label="Auction"
      onPointerMove={pull}
      onPointerUp={(event) => letGo(event, true)}
      onPointerCancel={(event) => letGo(event, false)}
      onClick={(event) => {
        if (performance.now() - drag.current.wasDragged < 80) return event.stopPropagation()
        if (info.stage === 'over') return canGoOn && !isLeaving ? (sound.ready(2), goOn()) : quicken()
        if ((event.target as Element).closest('button, .auc-lot')) return
        if (aiming !== null) sound.drop()
        setAiming(null)
        setLot(null)
        setGem(null)
      }}
    >
      {isTent ? <Tent screen={screen} places={places} /> : <Cloth screen={screen} places={places} people={info.seats.length} isThere={!view.isComing} hasTable={hasTable} control={cloth} />}
      <Fires screen={screen} lots={isBidding ? info.lots.filter(({ bidders }) => bidders.length > 1).map(({ key, bidders }) => `${key} ${bidders.length}`).join() : ''} />
      <h2 className="auc-title">Auction</h2>
      <ul className={`auc-seats ${info.seats.length > (settings.spo > 0 ? 3 : 4) ? 'are-many' : ''}`}>
        {info.seats.map((seat, i) => (
          <SeatOf key={seat.seat} seat={seat} place={i} screen={screen} places={places} isThinking={seat.isTurn && !seat.isYou} />
        ))}
      </ul>
      {!view.isComing && (
        <ul className="auc-lots">
          {info.lots.map((one) => (
            <LotOf
              key={one.key}
              lot={one}
              info={info}
              isUp={view.showdown?.lot === one.key}
              isOn={lot === one.key}
              isOver={gem !== null && pointed === one.key}
              isLit={gem !== null && canBid && !one.isShut}
              aim={aims === null ? null : aims.some((aim) => aim.lot === one.key)}
              hasQuarters={canBid && !isViewing && gem === null && aiming === null && !one.isShut && (!isThumb || lot === one.key)}
              onClick={() => clickLot(one)}
              onBid={(worth) => bid(one, worth)}
              onPoint={(isOn) => setPointed(isOn ? one.key : null)}
            />
          ))}
        </ul>
      )}
      <div className="auc-caption" style={at(places.caption)} aria-live="polite">
        {aiming !== null ? <b>Choose a lot</b> : info.stage !== 'over' && shown && (
          <>
            <b>{shown.name}</b>
            <span>{plainText(shown.text)}</span>
          </>
        )}
      </div>
      {info.purse && info.stage !== 'over' && (
        <Purse
          info={info}
          area={places.mat}
          screen={screen}
          isOn={info.isYourTurn || (isViewingStage && !info.isReady)}
          canBid={canBid}
          picked={gem}
          onGrab={grab}
          onPick={clickGem}
          onPass={passOrReady}
          canPass={isFree && ((isViewingStage && !info.isReady) || info.isYourTurn)}
        />
      )}
      {info.purse && info.stage !== 'over' && (
        <div className="auc-switch" role="group" aria-label="What a click on a lot does">
          <button aria-pressed={!isViewing} onClick={() => look(false)}>
            <img className="px" src={art('gems/blue')} alt="" draggable={false} />
            <b>Bid</b>
          </button>
          <button aria-pressed={isViewing} onClick={() => look(true)}>
            <PixelPicture name="lens" />
            <b>View</b>
          </button>
        </div>
      )}
      {info.stage !== 'over' && !view.isComing && info.spoils.length > 0 && (
        <button
          className={`auc-spoils ${canPlay && info.spoils.some((one) => one.canPlay) ? 'can-play' : ''}`}
          aria-label="Your spoils"
          onClick={() => {
            sound.riffle(0)
            setSheet({ type: 'tray' })
          }}
        >
          {info.spoils.map(({ id }, i) => (
            <span key={i} style={{ '--i': i - (info.spoils.length - 1) / 2 } as CSSProperties}>
              <SpoilCard spoil={id} />
            </span>
          ))}
        </button>
      )}
      {elsewhere.length > 0 && (
        <div className="auc-elsewhere">
          <b>Other auction</b>
          <span>
            {elsewhere.map((person, i) => (
              <i key={i} title={person.name} style={{ '--own': COLORS[person.color] } as CSSProperties}>
                <Portrait person={person} />
              </i>
            ))}
          </span>
        </div>
      )}
      <button className="tb quiet auc-menu" onClick={onMenu}>
        {watching ? 'Leave' : 'Menu'}
      </button>
      {view.showdown && <Standoff showdown={view.showdown} lot={info.lots.find(({ key }) => key === view.showdown!.lot)!} seats={info.seats} places={places} screen={screen} isTent={isTent} />}
      {view.played && (
        <div className="auc-played" style={{ '--own': info.seats[view.played.seat].color } as CSSProperties}>
          <SpoilCard spoil={view.played.spoil} />
          <Portrait person={info.seats[view.played.seat].person} />
        </div>
      )}
      {canGoOn && !watching && !isLeaving && <p className="auc-go-on">{isThumb ? 'Tap' : 'Click'} to continue</p>}
      {sheet?.type === 'look' && <Look lots={info.lots.filter(({ isGone }) => !isGone)} from={sheet.lot} screen={screen} onClose={() => setSheet(null)} />}
      {sheet?.type === 'tray' && <Tray spoils={info.spoils.map((one) => ({ ...one, canPlay: one.canPlay && canPlay }))} onPlay={play} onClose={() => setSheet(null)} />}
      {sheet?.type === 'gems' && <Gems gems={view.goods.gems} onDone={(gems) => (setSheet(null), spoil(sheet.spoil, { gems }))} onClose={() => setSheet(null)} />}
      {sheet?.type === 'kinds' && <Kinds kinds={(info.spoils.find(({ id }) => id === sheet.spoil)?.aims ?? []).flatMap(({ kind }) => (kind ? [kind] : []))} onDone={(kind) => (setSheet(null), spoil(sheet.spoil, { kind }))} onClose={() => setSheet(null)} />}
      {!busy && view.step?.type === 'pack' && view.step.options && !isLeaving && (
        <OpenPack key={`${view.log.length} ${view.step.pack}`} pack={view.step} options={view.step.options} seat={you} screen={screen} onKeep={(keep) => act({ type: 'unpack', seat: you, keep })} />
      )}
      {others(busy || isLeaving || sent === view)}
    </div>
  )
}

// ---------- What lies and stands there ----------

const numbersOf = (places: AuctionPlaces, screen: Screen) => JSON.stringify([places, screen.shape, screen.u])

function Cloth({ screen, places, people, isThere, hasTable, control }: { screen: Screen; places: AuctionPlaces; people: number; isThere: boolean; hasTable: boolean; control: { current: { leave: () => void } | null } }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const wasThere = useRef(isThere)
  const { x, y, w, h } = places.cloth
  const paint = useEffectEvent(() => layCloth(canvas.current!, screen, places, people, wasThere.current))
  const about = JSON.stringify([places.cloth, places.person, places.between, people, screen])
  useLayoutEffect(() => {
    const laid = paint()
    wasThere.current = true
    control.current = laid
    return () => {
      laid.stop()
      control.current = null
    }
  }, [about, control])
  // Your table stays to be seen until the cloth has covered it.
  const px = (value: number) => (value * screen.u).toFixed(1)
  const [left, top, right, bottom] = [px(x + 1), px(y + 1), px(x + w - 1), px(y + h - 1)]
  return (
    <>
      <div className="auc-space" style={hasTable ? { clipPath: `path(evenodd, "M0 0H${window.innerWidth}V${window.innerHeight}H0ZM${left} ${top}V${bottom}H${right}V${top}Z")` } : undefined}>
        <EmberSpace />
      </div>
      <canvas ref={canvas} className="auc-painted" aria-hidden="true" />
    </>
  )
}
function Tent({ screen, places }: { screen: Screen; places: AuctionPlaces }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pitch = useEffectEvent(() => pitchTent(canvas.current!, screen, places))
  const about = numbersOf(places, screen)
  useLayoutEffect(() => pitch(), [about])
  return <canvas ref={canvas} className="auc-painted" aria-hidden="true" />
}
/** A lot that two or more want burns along its edges, and the more want it the higher. */
function Fires({ screen, lots }: { screen: Screen; lots: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const own = canvas.current!
    if (!lots || !level()) return
    const size = Math.max(2, Math.round(screen.u * 0.3))
    fitToWindow(own, size)
    const cx = own.getContext('2d')!
    const burning = lots.split(',').map((text) => text.split(' ') as [key: string, bidders: string])
    const stop = living(14, () => {
      cx.clearRect(0, 0, own.width, own.height)
      const seconds = performance.now() / 1000
      for (const [i, [key, bidders]] of burning.entries()) {
        const face = own.parentElement?.querySelector(`[data-lot="${key}"] .auc-face`)?.getBoundingClientRect()
        if (!face) continue
        const [x, y, w, h] = [face.left, face.top, face.width, face.height].map((value) => value / size)
        const tall = [1.25, 1.7, 2.1, 2.4][Math.min(3, Number(bidders) - 2)]
        const count = Math.max(4, Math.round(w / 8))
        for (let k = 0; k <= count; k++) flameAt(cx, x + (w * k) / count, y + 3, seconds, tall * (0.8 + 0.35 * Math.sin(k * 2.7 + i)), k * 1.9 + i)
        for (const down of [0.3, 0.6, 0.92]) for (const side of [0, 1]) flameAt(cx, x + side * w + (side ? 1 : -1), y + h * down, seconds, tall * 0.8, down * 9 + side * 4 + i)
      }
    })
    return () => {
      stop()
      cx.clearRect(0, 0, own.width, own.height)
    }
  }, [lots, screen])
  return <canvas ref={canvas} className="auc-painted auc-fires" aria-hidden="true" />
}

// ---------- Everyone at it ----------

function SeatOf({ seat, place, screen, places, isThinking }: { seat: SeatInfo; place: number; screen: Screen; places: AuctionPlaces; isThinking: boolean }) {
  const { person, name, color, isTurn, isOut, isReady, gems, spoils } = seat
  return (
    <li className={`auc-seat ${isTurn ? 'is-turn' : ''} ${isOut ? 'is-out' : ''}`} data-seat={seat.seat} style={{ '--own': color } as CSSProperties}>
      <span className="auc-person">{places.isTent ? <Portrait person={person} /> : <Sitter person={person} tall={(places.person * 88) / 102} u={screen.u} place={place} />}</span>
      {isThinking ? <Doing what="choosing" /> : isReady !== null && (isReady || !seat.isYou) && <Doing what={isReady ? 'ready' : 'choosing'} />}
      <span className="auc-sign">
        <b><Dyed of={person}>{name}</Dyed></b>
        <span>
          {isOut ? (
            'Passed'
          ) : (
            <>
              <Pouch color={color} />
              <i aria-label={`${gems} gems`}>{gems}</i>
              {spoils > 0 && (
                <>
                  <img className="px auc-spoil-back" src={art('spoils/back')} alt="" draggable={false} />
                  <i aria-label={`${spoils} spoils`}>{spoils}</i>
                </>
              )}
            </>
          )}
        </span>
      </span>
    </li>
  )
}

const changed = (gem: number, worth: number) => (worth > gem ? 'is-more' : worth < gem ? 'is-less' : undefined)

interface LotProps {
  lot: LotInfo
  info: AuctionInfo
  /** It is in the middle right now. */
  isUp: boolean
  isOn: boolean
  isOver: boolean
  isLit: boolean
  /** Whether a spoil can be used on it. Null if none is being used. */
  aim: boolean | null
  hasQuarters: boolean
  onClick: () => void
  onBid: (gem: number) => void
  onPoint: (isOn: boolean) => void
}
function LotOf({ lot, info, isUp, isOn, isOver, isLit, aim, hasQuarters, onClick, onBid, onPoint }: LotProps) {
  const { key, ware, name, least, isChanged, sealed, isTied, bidders, isGone, winner } = lot
  const owner = winner === null ? null : info.seats.find(({ seat }) => seat === winner)!
  const press = (event: KeyboardEvent) => {
    if ((event.key !== 'Enter' && event.key !== ' ') || event.target !== event.currentTarget) return
    event.preventDefault()
    onClick()
  }
  const classes = ['auc-lot', isOn && 'is-on', isOver && 'is-over', isLit && 'is-lit', isGone && 'is-gone', isGone && winner === null && 'is-lost', isUp && 'is-up', aim === true && 'is-aim', aim === false && 'is-dim']
  return (
    <li
      className={classes.filter(Boolean).join(' ')}
      data-lot={key}
      role="button"
      tabIndex={isGone ? -1 : 0}
      aria-label={`${name}${least ? `, at least ${least}` : ''}`}
      onClick={onClick}
      onKeyDown={press}
      onPointerEnter={(event) => event.pointerType === 'mouse' && onPoint(true)}
      onPointerLeave={(event) => event.pointerType === 'mouse' && onPoint(false)}
    >
      <span className="auc-face">
        <WareCard ware={ware} />
        {hasQuarters && info.purse && (
          <span className={`auc-quarters ${info.purse.length > 4 ? 'with-false' : ''}`}>
            {info.purse.map(({ gem, worth, count }) => (
              <button
                key={gem}
                disabled={count === 0}
                aria-label={`Bid a ${gemLook(gem).name.toLowerCase()} gem, ${worth}`}
                style={{ '--gem': gemLook(gem).color } as CSSProperties}
                onClick={(event) => {
                  event.stopPropagation()
                  onBid(gem)
                }}
              >
                <Gem gem={gem} />
                <b className={changed(gem, worth)}>{worth}</b>
              </button>
            ))}
          </span>
        )}
      </span>
      {owner && (
        <span className="auc-owner" style={{ '--own': owner.color } as CSSProperties}>
          <Portrait person={owner.person} />
        </span>
      )}
      {least > 0 && !isGone && <em className={`auc-least ${isChanged ? 'is-changed' : ''}`}>Min {least}</em>}
      {sealed && !isGone && (
        <em className="auc-seal" role="img" aria-label="Sealed" style={{ '--own': sealed } as CSSProperties}>
          <PixelPicture name="lock" />
        </em>
      )}
      {isTied && <em className="auc-tied">Tied</em>}
      <span className="auc-bids">
        {bidders.map(({ seat, color, gems, sum, isLow }) => (
          <span key={seat} className={`auc-bid ${winner === seat ? 'has-won' : ''} ${isLow ? 'is-low' : ''}`} data-bidder={seat} style={{ '--own': color } as CSSProperties}>
            <span>{gems.map((gem, i) => (gem === null ? <Pouch key={i} color={color} /> : <Gem key={i} gem={gem} />))}</span>
            {sum !== null && <b>{sum}</b>}
          </span>
        ))}
      </span>
    </li>
  )
}

interface PurseProps {
  info: AuctionInfo
  area: Area
  screen: Screen
  isOn: boolean
  canBid: boolean
  picked: number | null
  canPass: boolean
  onGrab: (event: PointerEvent, gem: number) => void
  onPick: (gem: number) => void
  onPass: () => void
}
/** Your gems on the green mat, and the button. */
function Purse({ info, area, screen, isOn, canBid, picked, canPass, onGrab, onPick, onPass }: PurseProps) {
  const size = Math.max(2, Math.round(screen.u * 0.32))
  const mat = matPicture(Math.round((area.w * screen.u) / size), Math.round((area.h * screen.u) / size))
  const isMidway = info.isYourTurn && info.laid > 0
  return (
    <div className={`auc-mat ${isOn ? 'is-on' : ''}`} style={{ ...at(area), backgroundImage: `url(${mat})` }}>
      <em className="auc-label">Your gems</em>
      <div className={`auc-purse ${info.purse!.length > 4 ? 'with-false' : ''} ${info.isOut ? 'is-out' : ''} ${canBid ? 'can-bid' : ''}`}>
        {info.purse!.map(({ gem, worth, count }) => (
          <button
            key={gem}
            className={`auc-stock ${picked === gem ? 'is-picked' : ''}`}
            data-gem={gem}
            disabled={count === 0 || info.isOut}
            aria-label={`${gemLook(gem).name} gem, worth ${worth}, you have ${count}`}
            aria-pressed={picked === gem}
            style={{ '--gem': gemLook(gem).color } as CSSProperties}
            onPointerDown={(event) => onGrab(event, gem)}
            onClick={() => onPick(gem)}
          >
            <Gem gem={gem} />
            <b className={changed(gem, worth)}>{worth}</b>
            <i>{count}</i>
          </button>
        ))}
        <span className="auc-end">
          {info.most > 1 && (
            <span className="auc-pips" role="img" aria-label={`${info.isYourTurn ? info.most - info.laid : 0} bids left this turn`}>
              {Array.from({ length: info.most }, (_, i) => (
                <i key={i} className={info.isYourTurn && i < info.most - info.laid ? 'is-left' : undefined} />
              ))}
            </span>
          )}
          <button className={`auc-pass ${info.stage === 'viewing' || isMidway ? 'is-blue' : ''}`} disabled={!canPass} onClick={onPass}>
            {info.stage === 'viewing' ? 'Ready' : isMidway ? 'Done' : 'Pass'}
          </button>
        </span>
      </div>
    </div>
  )
}
